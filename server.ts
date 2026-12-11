import express from "express";
import cors from "cors";
import { parse as parseCSV } from "csv-parse/sync";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import net from "net";
import { XMLParser } from "fast-xml-parser";
import zlib from "zlib";
import http from "http";
import https from "https";
import crypto from "crypto";
import { GoogleGenAI, Type } from "@google/genai";
import OpenAI from "openai";
import Database from "better-sqlite3";
import { PRESET_LOGOS, PRESET_CATEGORIES, searchPresetLogos, findBestPresetLogo } from "./src/data/presetLogos";
function getPlayableSources(sources: any[]) {
  return sources;
}


interface LiveSource {
  id: string;
  url: string;
  province?: string;
  status: "active" | "inactive" | "unknown" | "checking";
  latency?: number;
  lastChecked?: string;
  channelId?: string;
}

interface Tag {
  id: string;
  name: string;
}
type Group = Tag;

interface Channel {
  id: string;
  name: string;
  logo: string;
  tagIds?: string[];
  groupIds?: string[];
  alias: string[];
  epgId: string;
  description?: string;
  province?: string;
  city?: string;
  category?: string;
  frequency?: string;
  gain?: number;
  disabled?: boolean;
  qingtingId?: string;
  radioCnId?: string;
  ximalayaId?: string;
  cnrId?: string;
  platformCount?: number;
  streamCount?: number;
  allStreamUrls?: string[];
  sources: LiveSource[];
}

// 统一重算频道派生字段（平台数量 / 直播流数量 / 全部直播流地址），
// 保证与平台 ID 及 sources 完全一致，避免写库时出现两套口径。
function refreshChannelDerivedFields(ch: Channel): Channel {
  const urls = Array.from(new Set(
    (ch.sources || [])
      .map((s) => (s?.url || "").trim())
      .filter(Boolean)
  ));
  ch.platformCount = [ch.qingtingId, ch.radioCnId, ch.ximalayaId, ch.cnrId]
    .filter((v) => !!(v && String(v).trim())).length;
  ch.streamCount = urls.length;
  ch.allStreamUrls = urls;
  return ch;
}

interface SyncConfig {
  id: string;
  name: string;
  url: string;
  type: "m3u" | "txt";
  autoSync: boolean;
  syncInterval: number; // working in hours (e.g. 1, 6, 12, 24)
  lastSynced?: string;
  status: "success" | "failed" | "never";
  message?: string;
  disabled?: boolean;
  consecutiveFailures?: number;
  contentHash?: string;
  description?: string;
  category?: string;
}

interface EpgSource {
  id: string;
  name: string;
  url: string;
  active: boolean;
  lastSynced?: string;
  status: "success" | "failed" | "never";
  message?: string;
}

interface TestStatus {
  status: "idle" | "running";
  total: number;
  checked: number;
  results: {
    id: string;
    channelId: string;
    url: string;
    status: "active" | "inactive";
    latency?: number;
  }[];
}

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "radio_data.json");

// Ensure data folder exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// In-Memory Database State
let tags: Tag[] = [];
let channels: Channel[] = [];
let syncConfigs: SyncConfig[] = [];
let epgSources: EpgSource[] = [];
let adminPassword = process.env.ADMIN_PASSWORD || "";
let githubProxy = "";
let geminiApiKey = "";
let aiProvider = "openrouter";
let openaiApiKey = "";
let openaiBaseUrl = "";
let openaiModel = "";
let openrouterApiKey = "";
let openrouterModel = "google/gemini-2.5-flash:free";
let autoCreateChannel = true;

// ==================== 直播源 URL → 平台 ID 匹配规则 ====================
// 导入时若名称/别名匹配不上，会尝试从直播源 URL 中解析出平台 ID（蜻蜓/云听/喜马/央广），
// 再用该 ID 反查系统中的电台，命中后把本次导入的名称并入该电台的别名。
interface StreamUrlMatchRule {
  platform: "qingtingId" | "radioCnId" | "ximalayaId" | "cnrId";
  label: string;
  enabled: boolean;
  // 从 URL 中提取 ID 的正则（第 1 个捕获组为 ID 数字段）
  pattern: string;
  // exact: 捕获值即平台 ID；suffix: 捕获值可能带位数前缀，需要按后缀生成候选 ID（如云听 11313 → 1313）
  matchMode: "exact" | "suffix";
}

const DEFAULT_STREAM_URL_MATCH_RULES: StreamUrlMatchRule[] = [
  { platform: "qingtingId", label: "蜻蜓FM", enabled: true, pattern: "qingting\\.fm/(?:live/)?(\\d+)", matchMode: "exact" },
  { platform: "radioCnId", label: "云听", enabled: true, pattern: "radio\\.cn/(?:\\d+/)?(?:stream_|radios/)(\\d+)", matchMode: "suffix" },
  { platform: "ximalayaId", label: "喜马拉雅", enabled: true, pattern: "ximalaya\\.com/[^\\s\"']*?/live/(\\d+)", matchMode: "exact" },
  { platform: "cnrId", label: "央广网", enabled: true, pattern: "cnr\\.cn/[^\\s\"']*?/(\\d{2,})(?:[/.]|$)", matchMode: "exact" }
];

let streamUrlMatchRules: StreamUrlMatchRule[] = DEFAULT_STREAM_URL_MATCH_RULES.map((r) => ({ ...r }));

// 从一组 URL 中解析出各平台的候选 ID 集合
function extractPlatformIdCandidates(urls: string[]): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>();
  const compiled: Array<{ rule: StreamUrlMatchRule; re: RegExp }> = [];
  for (const rule of streamUrlMatchRules) {
    if (!rule || !rule.enabled || !rule.pattern) continue;
    try {
      compiled.push({ rule, re: new RegExp(rule.pattern, "i") });
    } catch (err: any) {
      console.warn(`[StreamUrlRule] 正则无效（${rule.platform}）: ${rule.pattern} -> ${err.message}`);
    }
  }
  if (compiled.length === 0) return result;

  for (const url of urls) {
    if (!url || typeof url !== "string") continue;
    for (const { rule, re } of compiled) {
      re.lastIndex = 0;
      const m = re.exec(url);
      if (!m || !m[1]) continue;
      const digits = String(m[1]).replace(/\D/g, "");
      if (!digits) continue;

      const set = result.get(rule.platform) || new Set<string>();
      const exact = String(Number(digits));
      if (exact && exact !== "0") set.add(exact);
      if (rule.matchMode === "suffix") {
        for (let i = 1; i <= digits.length - 2; i++) {
          const cand = String(Number(digits.slice(i)));
          if (cand && cand !== "0") set.add(cand);
        }
      }
      result.set(rule.platform, set);
    }
  }
  return result;
}

const SQLITE_DB_PATH = path.join(DATA_DIR, "radio_sqlite.db");
let db: Database.Database;

function initSqlite() {
  try {
    db = new Database(SQLITE_DB_PATH);
    
    // Enable WAL mode for high performance concurrency and stability
    db.pragma("journal_mode = WAL");
    db.pragma("synchronous = NORMAL");
  } catch (err: any) {
    console.error("[SQLite Init Error] Database file may be corrupt:", err);
    if (err.code === "SQLITE_CORRUPT" || err.message?.includes("corrupt") || err.message?.includes("malformed")) {
      console.log("[SQLite Recovery] Attempting to recover from corrupt database file...");
      try {
        if (db) {
          try { db.close(); } catch (_) {}
        }
        const corruptPath = SQLITE_DB_PATH + ".corrupt";
        if (fs.existsSync(corruptPath)) {
          fs.unlinkSync(corruptPath);
        }
        fs.renameSync(SQLITE_DB_PATH, corruptPath);
        console.log(`[SQLite Recovery] Corrupt database moved to ${corruptPath}`);
        
        // Remove WAL and SHM files
        const walPath = SQLITE_DB_PATH + "-wal";
        if (fs.existsSync(walPath)) {
          try { fs.unlinkSync(walPath); } catch (_) {}
        }
        const shmPath = SQLITE_DB_PATH + "-shm";
        if (fs.existsSync(shmPath)) {
          try { fs.unlinkSync(shmPath); } catch (_) {}
        }
        
        db = new Database(SQLITE_DB_PATH);
        db.pragma("journal_mode = WAL");
        db.pragma("synchronous = NORMAL");
        console.log("[SQLite Recovery] Fresh database initialized successfully!");
      } catch (recoveryErr: any) {
        console.error("[SQLite Recovery Error] Critical: Failed to recover/recreate database:", recoveryErr);
        throw recoveryErr;
      }
    } else {
      throw err;
    }
  }

  // Create tables structured for fast access
  db.exec(`
    CREATE TABLE IF NOT EXISTS tags (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sortOrder INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS channels (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      logo TEXT,
      sortOrder INTEGER DEFAULT 0,
      tagIds TEXT,
      alias TEXT,
      epgId TEXT,
      description TEXT,
      province TEXT,
      city TEXT,
      category TEXT,
      frequency TEXT,
      gain REAL DEFAULT 1,
      disabled INTEGER DEFAULT 0,
      qingtingId TEXT,
      radioCnId TEXT,
      ximalayaId TEXT,
      cnrId TEXT,
      platformCount INTEGER DEFAULT 0,
      streamCount INTEGER DEFAULT 0,
      allStreamUrls TEXT
    );
    CREATE TABLE IF NOT EXISTS qtfm_epg_cache (
      qingtingId TEXT PRIMARY KEY,
      channelName TEXT,
      updatedAt TEXT,
      programsJson TEXT
    );
    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY,
      channelId TEXT NOT NULL,
      url TEXT NOT NULL,
      status TEXT,
      latency INTEGER,
      lastChecked TEXT
    );
    CREATE TABLE IF NOT EXISTS sync_configs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      url TEXT,
      type TEXT,
      autoSync INTEGER,
      syncInterval INTEGER,
      lastSynced TEXT,
      status TEXT,
      message TEXT,
      disabled INTEGER,
      consecutiveFailures INTEGER,
      contentHash TEXT
          );
    CREATE TABLE IF NOT EXISTS epg_sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      url TEXT,
      active INTEGER,
      lastSynced TEXT,
      status TEXT,
      message TEXT
    );
    CREATE TABLE IF NOT EXISTS cron_jobs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      startTime TEXT,
      intervalMinutes INTEGER,
      active INTEGER DEFAULT 0,
      lastRun TEXT,
      nextRun TEXT
    );
    CREATE TABLE IF NOT EXISTS cron_logs (
      id TEXT PRIMARY KEY,
      jobId TEXT NOT NULL,
      runAt TEXT NOT NULL,
      status TEXT NOT NULL,
      message TEXT
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);

  // 1. Migrate groups table to tags if it exists
  try {
    const tableCheck = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='groups'").get();
    if (tableCheck) {
      console.log("[Migration] SQLite 'groups' table found, renaming/migrating to 'tags'...");
      db.exec(`
        CREATE TABLE IF NOT EXISTS tags (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          sortOrder INTEGER DEFAULT 0
        );
      `);
      db.exec("INSERT OR IGNORE INTO tags (id, name) SELECT id, name FROM groups;");
      db.exec("DROP TABLE groups;");
      console.log("[Migration] SQLite 'groups' to 'tags' migration successfully complete!");
    }
  } catch (err) {
    console.error("[Migration Error] failed to rename/migrate groups to tags:", err.message);
  }

  // 2. Add tagIds column to channels if missing, and copy/migrate groupIds
  try {
    db.prepare("SELECT tagIds FROM channels LIMIT 1").get();
  } catch (err) {
    console.log("[Migration] SQLite 'channels.tagIds' column missing, performing migration...");
    try {
      db.exec("ALTER TABLE channels ADD COLUMN tagIds TEXT");
      db.exec("UPDATE channels SET tagIds = groupIds");
      console.log("[Migration] SQLite 'tagIds' column added and populated!");
    } catch (e) {
      console.error("[Migration Error] failed to migrate tagIds on channels:", e.message);
    }
  }

  // Ensure optimized indices for speedy lookups
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_sources_channelId ON sources(channelId);
    CREATE INDEX IF NOT EXISTS idx_sources_status ON sources(status);
  `);

  // Migration: Add sortOrder to tags table if it doesn't exist
  try {
    db.prepare("SELECT sortOrder FROM tags LIMIT 1").get();
  } catch (err) {
    db.exec("ALTER TABLE tags ADD COLUMN sortOrder INTEGER DEFAULT 0");
  }
  // Migration: Add sortOrder to channels table if it doesn't exist
  try {
    db.prepare("SELECT sortOrder FROM channels LIMIT 1").get();
  } catch (err) {
    db.exec("ALTER TABLE channels ADD COLUMN sortOrder INTEGER DEFAULT 0");
  }

  // Migration: Add description, province, city, category, frequency, gain to channels table if they don't exist
  const newCols = [
    { name: 'description', def: 'TEXT' },
    { name: 'province', def: 'TEXT' },
    { name: 'city', def: 'TEXT' },
    { name: 'category', def: 'TEXT' },
    { name: 'frequency', def: 'TEXT' },
    { name: 'gain', def: 'REAL DEFAULT 1' },
    { name: 'disabled', def: 'INTEGER DEFAULT 0' },
    // 平台 ID（蜻蜓FM / 云听 / 喜马拉雅 / 央广网）
    { name: 'radioCnId', def: 'TEXT' },
    { name: 'ximalayaId', def: 'TEXT' },
    { name: 'cnrId', def: 'TEXT' },
    // 派生字段（直播流与平台统计，写库前统一重算）
    { name: 'platformCount', def: 'INTEGER DEFAULT 0' },
    { name: 'streamCount', def: 'INTEGER DEFAULT 0' },
    { name: 'allStreamUrls', def: 'TEXT' }
  ];
  for (const col of newCols) {
    try {
      db.prepare(`SELECT ${col.name} FROM channels LIMIT 1`).get();
    } catch (err) {
      try {
        db.exec(`ALTER TABLE channels ADD COLUMN ${col.name} ${col.def}`);
      } catch (e: any) {
        console.error(`[Migration Error] failed to add column ${col.name}:`, e.message);
      }
    }
  }

  // Migration: 清理已废弃的历史字段（聚合源ID / 主直播流地址）
  for (const deprecatedCol of ["aggregatorSourceId", "primaryStreamUrl"]) {
    try {
      db.prepare(`SELECT ${deprecatedCol} FROM channels LIMIT 1`).get();
      db.exec(`ALTER TABLE channels DROP COLUMN ${deprecatedCol}`);
      console.log(`[Migration] SQLite 'channels' ${deprecatedCol} column dropped!`);
    } catch (_) {
      // 字段不存在或当前 SQLite 版本不支持 DROP COLUMN，忽略即可
    }
  }

  // Migration: Add qingtingId to channels table if it doesn't exist
  try {
    db.prepare("SELECT qingtingId FROM channels LIMIT 1").get();
  } catch (_) {
    try {
      db.exec("ALTER TABLE channels ADD COLUMN qingtingId TEXT;");
      console.log("[Migration] SQLite 'channels' qingtingId column added!");
    } catch (e: any) {
      console.error("[Migration Error] failed to add qingtingId to channels:", e.message);
    }
  }

  // Migration: Add radioCnId to channels table if it doesn't exist
  try {
    db.prepare("SELECT radioCnId FROM channels LIMIT 1").get();
  } catch (_) {
    try {
      db.exec("ALTER TABLE channels ADD COLUMN radioCnId TEXT;");
      console.log("[Migration] SQLite 'channels' radioCnId column added!");
    } catch (e: any) {
      console.error("[Migration Error] failed to add radioCnId to channels:", e.message);
    }
  }

  // Migration: Add description, category to sync_configs table if they don't exist
  try {
    db.prepare("SELECT description FROM sync_configs LIMIT 1").get();
  } catch (err) {
    try {
      db.exec("ALTER TABLE sync_configs ADD COLUMN description TEXT");
      db.exec("ALTER TABLE sync_configs ADD COLUMN category TEXT");
      console.log("[Migration] SQLite 'sync_configs' description & category columns added!");
    } catch (e: any) {
      console.error("[Migration Error] failed to add description/category to sync_configs:", e.message);
    }
  }

  // Seed default cron jobs
  const insertCronJob = db.prepare(`
    INSERT OR IGNORE INTO cron_jobs (id, name, startTime, intervalMinutes, active)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertCronJob.run("job_epg_sync", "EPG 自动同步", "02:00", 1440, 0);
  insertCronJob.run("job_qtfm_epg_sync", "蜻蜓FM EPG 自动同步", "01:00", 360, 1);
  insertCronJob.run("job_github_import", "GitHub 源自动导入", "03:00", 1440, 0);
  insertCronJob.run("job_check_lines", "直播源线路可用性检测", "04:00", 1440, 0);
  insertCronJob.run("job_system_backup", "系统数据自动硬备份", "05:00", 1440, 0);
}

const EPG_CACHE_DIR = path.join(DATA_DIR, "epg_cache_sources");
if (!fs.existsSync(EPG_CACHE_DIR)) {
  fs.mkdirSync(EPG_CACHE_DIR, { recursive: true });
}

// In-Memory cache for loaded EPG configurations to avoid reading from disk on every route hit
const loadedEpgCaches: Record<string, Record<string, { displayNames: string[], programs: { start: string, stop: string, title: string, desc: string }[] }>> = {};
const testStatus: TestStatus = {
  status: "idle",
  total: 0,
  checked: 0,
  results: [],
};

// Strip bitrate and resolution details from channel names (e.g. CCTV13 4M1080 -> CCTV13, iHot爱青春 7.5M1080 -> iHot爱青春)
function stripBitrateAndResolution(name: string): string {
  if (!name) return "";
  let clean = name.trim();

  // Remove common Chinese/English quality tags optionally appended mid-string or at the end
  clean = clean.replace(/(?:\s+|-|_)*(?:高清|超清|标清|蓝光|原画|1080[pPiI]|720[pPiI]|576[pPiI]|480[pPiI]|4[kK]|8[kK]|HEVC|hevc|H265|h265|H264|h264)+/g, " ");

  // Remove bracketed resolution or bitrate, e.g. "[1080p]", "(4M1080)", "[7.5M1080]"
  clean = clean.replace(/[\[(]\s*(?:480|576|720|1080|1280|1440|1920|2160|4320|[48][kK]|\d+(?:\.\d+)?[MmGg]\d*)[pPiI]?\s*[\])]/gi, "");

  // Remove trailing or mid-string bandwidth and pixel specs (e.g., " 4M1080", " 7.5M1080", " 8M")
  clean = clean.replace(/(?:\s+|-|_)+(?:\d+(?:\.\d+)?[MmGg](?:[bB][pP][sS])?\d*[pPiI]?)/gi, "");

  // Remove trailing or mid-string numerical resolution tags (e.g., " 1080", " 720")
  clean = clean.replace(/(?:\s+|-|_)+(?:(?:480|576|720|1080|1280|1440|1920|2160|4320|[48][kK])(?:[pPiI]\d*|fps|FPS)?|\d+[pPiI]\d*)/gi, "");

  // Remove empty brackets or parentheses remaining from substitutions
  clean = clean.replace(/(?:\s+|-|_)*[\[()\]]/g, "");

  // Strip leading and trailing commas (half & full width), semicolons, colons, spaces
  clean = clean.replace(/^[,\s，;；:：]+|[,\s，;；:：]+$/g, "");

  return clean.trim();
}

// Clean channel name by stripping bitrate/resolution and removing leading/trailing punctuation
function cleanChannelName(name: string): string {
  if (!name) return "";
  let clean = stripBitrateAndResolution(name);
  clean = clean.replace(/^[,\s，;；:：]+|[,\s，;；:：]+$/g, "");
  return clean.trim();
}

// Normalize channel names by making them lower-case and stripping all spaces/whitespace to support smart matching (e.g., "cctv-1 综合" matches "cctv-1综合")
function normalizeChannelName(name: string): string {
  if (!name) return "";
  const stripped = cleanChannelName(name);
  let clean = stripped.toLowerCase().replace(/[\s,，;；:：]+/g, "");
  
  // Custom smart matching for CCTV channels (e.g., CCTV-1, CCTV1, CCTV1HD, CCTV-1综合, CCTV-1 综合HD, cctv 1, CCTV 5+)
  // We match cctv followed by optional separator and a digit, plus optional "+"
  const cctvMatch = clean.match(/^cctv[-_]?(\d+)(\+)?/);
  if (cctvMatch) {
    const num = cctvMatch[1];
    const plus = cctvMatch[2] || "";
    return `cctv${num}${plus}`;
  }
  
  // For other channels, remove hyphens, spaces, and common quality tags to improve match rates
  return clean
    .replace(/[-_.\s]+/g, "")
    .replace(/(hd|uhd|fhd|ud|4k|8k|高清|超清|标清|sdi|channel|tv)/g, "");
}

interface QtfmStation {
  id: string;
  name: string;
  description: string;
  logo: string;
  province: string;
  city: string;
  category: string;
  streamId?: string;
}

let qtfmStations: QtfmStation[] = [];
function loadQtfmStations() {
  try {
    const qtfmPath = path.join(process.cwd(), "qtfm.csv");
    if (fs.existsSync(qtfmPath)) {
      const content = fs.readFileSync(qtfmPath, "utf-8");
      const records = parseCSV(content, { columns: true, skip_empty_lines: true });
      qtfmStations = records.map((r: any) => ({
        id: r["电台ID"] || "",
        name: (r["电台名称"] || "").trim(),
        description: (r["电台描述"] || "").trim(),
        logo: (r["封面图"] || "").trim(),
        province: (r["所属省份"] || "").trim(),
        city: (r["所属城市"] || "").trim(),
        category: (r["所属分类"] || "").trim(),
        streamId: (r["直播流ID"] || "").trim(),
      })).filter((s: QtfmStation) => s.name);
      console.log(`[QTFM] Loaded ${qtfmStations.length} radio stations from qtfm.csv`);
    }
  } catch (err) {
    console.error("[QTFM] Failed to load qtfm.csv:", err);
  }
}
loadQtfmStations();

function findQtfmStation(name: string): QtfmStation | null {
  if (!name || qtfmStations.length === 0) return null;
  const clean = name.toLowerCase().replace(/[\s\-_()（）\[\]【】·.]+/g, "");
  
  // 1. Exact match
  const exact = qtfmStations.find(s => s.name === name || s.name.toLowerCase() === name.toLowerCase());
  if (exact) return exact;

  // 2. Normalized exact match
  const normExact = qtfmStations.find(s => s.name.toLowerCase().replace(/[\s\-_()（）\[\]【】·.]+/g, "") === clean);
  if (normExact) return normExact;

  // 3. Substring match
  const sub = qtfmStations.find(s => {
    const sClean = s.name.toLowerCase().replace(/[\s\-_()（）\[\]【】·.]+/g, "");
    return sClean.includes(clean) || clean.includes(sClean);
  });
  if (sub) return sub;

  return null;
}

/**
 * 使用正则表达式从 CSV 行或任意对象中智能提取所有播放源 (Live Stream URLs)
 * 支持识别常见播放源列名 (播放源, 直播流, 流地址, 播放地址, 音频源等)
 * 以及通过正则扫描所有字段自动提取 http/https/rtmp/m3u8 播放源
 * 过滤图片/台标等静态资源，支持单行多个播放源提取与去重
 */
function extractStreamUrlsWithRegex(row: Record<string, any>, isQingting = false, isRadioCn = false): string[] {
  const extractedUrls: string[] = [];
  const seenUrls = new Set<string>();

  // 1. 匹配常见音视频直播流 URL 协议与格式的正则表达式
  const STREAM_URL_REGEX = /(?:https?|rtmp|rtsp|mms|hls):\/\/[^\s"'<>,;|\^`\\{}[\]()]+/gi;
  // 图片/封面台标过滤正则
  const IMAGE_EXT_REGEX = /\.(?:png|jpe?g|webp|gif|svg|ico|bmp)(?:\?.*)?$/i;

  const addUrl = (rawUrl: string) => {
    if (!rawUrl) return;
    const cleanUrl = rawUrl.trim();
    if (!cleanUrl) return;
    // 排除纯图片/台标链接
    if (IMAGE_EXT_REGEX.test(cleanUrl)) return;
    if (seenUrls.has(cleanUrl)) return;

    if (
      cleanUrl.startsWith("http://") ||
      cleanUrl.startsWith("https://") ||
      cleanUrl.startsWith("rtmp://") ||
      cleanUrl.startsWith("rtsp://") ||
      cleanUrl.startsWith("mms://")
    ) {
      seenUrls.add(cleanUrl);
      extractedUrls.push(cleanUrl);
    }
  };

  const extractUrlsFromText = (text: string) => {
    if (!text || typeof text !== "string") return;
    const matches = text.match(STREAM_URL_REGEX);
    if (matches && matches.length > 0) {
      for (const m of matches) {
        const clean = m.replace(/[;,|]+$/, "").trim();
        addUrl(clean);
      }
    }
  };

  // 2. 优先检索专用于“播放源/直播流”的列名列表（包含多语言与中文多种命名变体）
  const STREAM_COLUMN_KEYS = [
    '播放源', '播放源地址', '播放源链接', '播放源1', '播放源2', '播放源3', '播放源4', '播放源5',
    '直播流', '直播流地址', '直播流链接', '直播流1', '直播流2', '直播流3', '直播流4', '直播流5',
    '直播源', '直播源地址', '直播源1', '直播源2', '直播源3',
    '播放地址', '播放地址1', '播放地址2', '播放链接', '播放列表', '播放URL', '播放url',
    '音频源', '音频地址', '音频流', '音频链接', '电台流', '电台源', '频道流', '频道源',
    '流地址', '流链接', '流媒体', '流媒体地址', '直播地址', '视频源', '流', '主源', '备用源',
    'm3u8', 'm3u8_url', 'm3u8地址', 'm3u8链接', 'm3u8Url',
    'mp3', 'mp3_url', 'aac', 'flv',
    'stream', 'stream_url', 'streamUrl', 'streams', 'stream_urls',
    'live_url', 'liveUrl', 'play_url', 'playUrl', 'audio_url', 'audioUrl',
    'url', 'URL', 'Url', 'urls', 'link', 'Link', 'source', 'Source', 'sources', 'play_sources',
    '直播流ID', 'stream_id', 'live_id'
  ];

  for (const key of STREAM_COLUMN_KEYS) {
    if (row[key] !== undefined && row[key] !== null) {
      const val = String(row[key]).trim();
      if (val) {
        // 先用正则匹配
        extractUrlsFromText(val);

        // 如果正则没有匹配到完整 URL，但内容包含用逗号/分号/换行分隔的片段
        if (extractedUrls.length === 0) {
          const parts = val.split(/[\r\n;,|]+/).map(s => s.trim()).filter(Boolean);
          for (const part of parts) {
            extractUrlsFromText(part);
            if (part.startsWith("http://") || part.startsWith("https://")) {
              addUrl(part);
            }
          }
        }
      }
    }
  }

  // 3. 动态模糊匹配包含“源”、“流”、“stream”、“m3u8”、“play”且不等于 logo/台标的列名
  for (const [colName, colVal] of Object.entries(row)) {
    if (!colVal || typeof colVal !== "string") continue;
    const lowerCol = colName.toLowerCase().trim();
    if (lowerCol.includes("台标") || lowerCol.includes("logo") || lowerCol.includes("cover") || lowerCol.includes("icon") || lowerCol.includes("封面")) {
      continue;
    }
    if (
      lowerCol.includes("源") ||
      lowerCol.includes("流") ||
      lowerCol.includes("stream") ||
      lowerCol.includes("play") ||
      lowerCol.includes("m3u8") ||
      lowerCol.includes("live") ||
      lowerCol.includes("audio")
    ) {
      extractUrlsFromText(colVal);
    }
  }

  // 4. 全行正则兜底：如果前几步仍未提取到任何播放源，使用正则扫描行中所有字段
  if (extractedUrls.length === 0) {
    for (const [colName, colVal] of Object.entries(row)) {
      if (!colVal || typeof colVal !== "string") continue;
      const lowerCol = colName.toLowerCase().trim();
      if (lowerCol.includes("台标") || lowerCol.includes("logo") || lowerCol.includes("cover") || lowerCol.includes("icon") || lowerCol.includes("封面")) {
        continue;
      }
      extractUrlsFromText(colVal);
    }
  }

  // 5. 针对未提供直链的蜻蜓FM ID做回退支持
  if (extractedUrls.length === 0 && (isQingting || (!isRadioCn && (row['qingtingId'] || row['qingting_id'])))) {
    const qId = (row['qingtingId'] || row['qingting_id'] || row['电台ID'] || row['id'] || '').toString().trim();
    if (qId && /^\d+$/.test(qId)) {
      extractedUrls.push(`https://lhttp.qingting.fm/live/${qId}/64k.mp3`);
    }
  }

  return extractedUrls;
}

interface RadioCnStation {
  id: string;
  name: string;
  province: string;
  city: string;
  category: string;
  frequency: string;
  logo: string;
  streamUrl: string;
  streamUrls?: string[];
  description: string;
}

let radioCnStations: RadioCnStation[] = [];
function loadRadioCnStations() {
  try {
    const rcnPath = path.join(process.cwd(), "radio_cn_channels.csv");
    if (fs.existsSync(rcnPath)) {
      const content = fs.readFileSync(rcnPath, "utf-8");
      const records = parseCSV(content, { columns: true, skip_empty_lines: true, trim: true, relax_quotes: true, relax_column_count: true });
      radioCnStations = records.map((r: any) => {
        const streamUrls = extractStreamUrlsWithRegex(r, false, true);
        return {
          id: (r["电台ID"] || r["频道ID"] || r["广播ID"] || r["radio_cn_id"] || r["radioCnId"] || r["channel_id"] || r["id"] || "").trim(),
          name: (r["电台名称"] || r["频道名称"] || r["广播名称"] || r["channel_name"] || r["name"] || "").trim(),
          province: (r["所属省份"] || r["省份"] || r["province"] || "").trim(),
          city: (r["所属城市"] || r["城市"] || r["city"] || "").trim(),
          category: (r["所属分类"] || r["分类"] || r["category"] || "").trim(),
          frequency: (r["频率"] || r["调频"] || r["frequency"] || "").trim(),
          logo: (r["台标"] || r["封面图"] || r["图标"] || r["封面"] || r["logo"] || "").trim(),
          streamUrl: streamUrls[0] || (r["播放源"] || r["直播流"] || r["直播流地址"] || r["播放地址"] || r["stream_url"] || r["url"] || "").trim(),
          streamUrls: streamUrls,
          description: (r["电台描述"] || r["描述"] || r["简介"] || r["description"] || "").trim(),
        };
      }).filter((s: RadioCnStation) => s.name);
      console.log(`[RadioCN] Loaded ${radioCnStations.length} radio stations with regex stream parsing from radio_cn_channels.csv`);
    }
  } catch (err) {
    console.error("[RadioCN] Failed to load radio_cn_channels.csv:", err);
  }
}
loadRadioCnStations();

function findRadioCnStation(name: string): RadioCnStation | null {
  if (!name || radioCnStations.length === 0) return null;
  const clean = name.toLowerCase().replace(/[\s\-_()（）\[\]【】·.]+/g, "");
  const exact = radioCnStations.find(s => s.name === name || s.name.toLowerCase() === name.toLowerCase());
  if (exact) return exact;
  const normExact = radioCnStations.find(s => s.name.toLowerCase().replace(/[\s\-_()（）\[\]【】·.]+/g, "") === clean);
  if (normExact) return normExact;
  const sub = radioCnStations.find(s => {
    const sClean = s.name.toLowerCase().replace(/[\s\-_()（）\[\]【】·.]+/g, "");
    return sClean.includes(clean) || clean.includes(sClean);
  });
  if (sub) return sub;
  return null;
}

// Fetch live EPG from Qingting FM API: https://webapi.qingting.fm/api/mobile/radio/channels/{qingtingId}/
async function fetchQingtingEpg(qingtingId: string): Promise<{ channelName: string; programs: any[] } | null> {
  if (!qingtingId) return null;
  try {
    const url = `https://webapi.qingting.fm/api/mobile/radio/channels/${qingtingId}/`;
    const resp = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      }
    });
    if (resp.ok) {
      const json = await resp.json();
      const rawProgs = json?.playBill?.today || json?.data?.programs || [];
      const channelName = json?.channelInfo?.name || json?.data?.channelName || "";
      if (Array.isArray(rawProgs) && rawProgs.length > 0) {
        const formatted = rawProgs.map((p: any) => ({
          time: p.durationStr || (p.mediaParams?.startTime ? `${p.mediaParams.startTime.slice(0, 2)}:${p.mediaParams.startTime.slice(2, 4)}` : "00:00"),
          title: p.title || "暂无节目",
          broadcaster: p.broadcasterNames || "",
          durationStr: p.durationStr || "",
          from: p.from || ""
        }));
        return {
          channelName,
          programs: formatted
        };
      }
    }
  } catch (e: any) {
    console.error(`[QTFM EPG Fetch Error] Failed to fetch for qingtingId ${qingtingId}:`, e.message || e);
  }
  return null;
}

// Scheduled & manual bulk sync task for all Qingting FM radio channels
async function syncAllQingtingEpgs(): Promise<{ successCount: number; totalCount: number }> {
  const targets = channels.filter((c) => c.qingtingId || findQtfmStation(c.name)?.id);
  let successCount = 0;
  const saveEpgStmt = db.prepare("INSERT OR REPLACE INTO qtfm_epg_cache (qingtingId, channelName, updatedAt, programsJson) VALUES (?, ?, ?, ?)");

  for (const ch of targets) {
    const qId = ch.qingtingId || findQtfmStation(ch.name)?.id;
    if (!qId) continue;
    if (!ch.qingtingId) {
      ch.qingtingId = qId;
      try { db.prepare("UPDATE channels SET qingtingId = ? WHERE id = ?").run(qId, ch.id); } catch (_) {}
    }
    const data = await fetchQingtingEpg(qId);
    if (data && data.programs && data.programs.length > 0) {
      successCount++;
      const now = new Date().toISOString();
      try {
        saveEpgStmt.run(qId, data.channelName || ch.name, now, JSON.stringify(data.programs));
      } catch (err: any) {
        console.error(`[QTFM Cache Save Error] for qingtingId ${qId}:`, err.message || err);
      }
    }
  }
  console.log(`[QTFM Cron Task] Synced EPG for ${successCount}/${targets.length} Qingting FM radio channels.`);
  return { successCount, totalCount: targets.length };
}

// Split category string into individual clean category names (e.g. "双语台、音乐台" -> ["双语台", "音乐台"])
function parseCategoryNames(categoryInput: string | string[]): string[] {
  if (!categoryInput) return [];
  const rawList = Array.isArray(categoryInput) ? categoryInput : [categoryInput];
  const results: string[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== "string") continue;
    // Split by delimiters: 顿号 、, half-width , full-width ，, semicolon ; ；, slash / \, pipe |, plus +, and whitespace
    const parts = item
      .split(/[,;，；、/|\\+&\s]+/)
      .map((s) => s.trim().replace(/^[,\s，;；:：、]+|[,\s，;；:：、]+$/g, ""))
      .filter(Boolean);
    results.push(...parts);
  }

  return Array.from(new Set(results));
}

// Find or create tag entities for category names, returning resolved tag IDs
function resolveCategoryTagIds(categoryInput: string | string[], allowCreate: boolean = autoCreateChannel): string[] {
  const catNames = parseCategoryNames(categoryInput);
  if (catNames.length === 0) return [];

  const tagIds: string[] = [];
  for (const catName of catNames) {
    let existingGroup = tags.find((g) => g.name.toLowerCase() === catName.toLowerCase());
    if (!existingGroup) {
      if (!allowCreate) continue;
      existingGroup = {
        id: "g_" + Math.random().toString(36).substring(2, 10),
        name: catName,
      };
      tags.push(existingGroup);
      try {
        db.prepare("INSERT OR IGNORE INTO tags (id, name, type) VALUES (?, ?, ?)").run(existingGroup.id, existingGroup.name, "category");
      } catch (e) {}
    }
    if (existingGroup && !tagIds.includes(existingGroup.id)) {
      tagIds.push(existingGroup.id);
    }
  }
  return tagIds;
}

// 34 standard provincial administrative regions in China
export const ALL_STANDARD_PROVINCES = [
  "北京", "天津", "河北", "山西", "内蒙古",
  "辽宁", "吉林", "黑龙江",
  "上海", "江苏", "浙江", "安徽", "福建", "江西", "山东",
  "河南", "湖北", "湖南", "广东", "广西", "海南",
  "重庆", "四川", "贵州", "云南", "西藏",
  "陕西", "甘肃", "青海", "宁夏", "新疆",
  "香港", "澳门", "台湾"
];

const PROVINCE_MAP: Record<string, string> = {
  "北京市": "北京", "北京": "北京",
  "上海市": "上海", "上海": "上海",
  "天津市": "天津", "天津": "天津",
  "重庆市": "重庆", "重庆": "重庆",
  "江苏省": "江苏", "江苏": "江苏",
  "浙江省": "浙江", "浙江": "浙江",
  "安徽省": "安徽", "安徽": "安徽",
  "福建省": "福建", "福建": "福建",
  "江西省": "江西", "江西": "江西",
  "山东省": "山东", "山东": "山东",
  "广东省": "广东", "广东": "广东",
  "广西壮族自治区": "广西", "广西省": "广西", "广西": "广西",
  "海南省": "海南", "海南": "海南",
  "河南省": "河南", "河南": "河南",
  "湖北省": "湖北", "湖北": "湖北",
  "湖南省": "湖南", "湖南": "湖南",
  "河北省": "河北", "河北": "河北",
  "山西省": "山西", "山西": "山西",
  "内蒙古自治区": "内蒙古", "内蒙古": "内蒙古", "内蒙": "内蒙古",
  "辽宁省": "辽宁", "辽宁": "辽宁",
  "吉林省": "吉林", "吉林": "吉林",
  "黑龙江省": "黑龙江", "黑龙江": "黑龙江",
  "四川省": "四川", "四川": "四川",
  "贵州省": "贵州", "贵州": "贵州",
  "云南省": "云南", "云南": "云南",
  "西藏自治区": "西藏", "西藏": "西藏",
  "陕西省": "陕西", "陕西": "陕西",
  "甘肃省": "甘肃", "甘肃": "甘肃",
  "青海省": "青海", "青海": "青海",
  "宁夏回族自治区": "宁夏", "宁夏": "宁夏",
  "新疆维吾尔自治区": "新疆", "新疆": "新疆",
  "香港特别行政区": "香港", "香港": "香港",
  "澳门特别行政区": "澳门", "澳门": "澳门",
  "台湾省": "台湾", "台湾": "台湾"
};

const CITY_TO_PROVINCE: Record<string, { province: string; city: string }> = {
  "广州": { province: "广东", city: "广州" }, "深圳": { province: "广东", city: "深圳" }, "佛山": { province: "广东", city: "佛山" }, "东莞": { province: "广东", city: "东莞" }, "珠海": { province: "广东", city: "珠海" }, "惠州": { province: "广东", city: "惠州" }, "中山": { province: "广东", city: "中山" }, "江门": { province: "广东", city: "江门" }, "湛江": { province: "广东", city: "湛江" }, "汕头": { province: "广东", city: "汕头" }, "茂名": { province: "广东", city: "茂名" }, "肇庆": { province: "广东", city: "肇庆" }, "梅州": { province: "广东", city: "梅州" }, "清远": { province: "广东", city: "清远" }, "阳江": { province: "广东", city: "阳江" }, "韶关": { province: "广东", city: "韶关" }, "潮州": { province: "广东", city: "潮州" }, "揭阳": { province: "广东", city: "揭阳" }, "云浮": { province: "广东", city: "云浮" }, "汕尾": { province: "广东", city: "汕尾" }, "河源": { province: "广东", city: "河源" }, "羊城": { province: "广东", city: "广州" }, "鹏城": { province: "广东", city: "深圳" },
  "杭州": { province: "浙江", city: "杭州" }, "宁波": { province: "浙江", city: "宁波" }, "温州": { province: "浙江", city: "温州" }, "绍兴": { province: "浙江", city: "绍兴" }, "嘉兴": { province: "浙江", city: "嘉兴" }, "金华": { province: "浙江", city: "金华" }, "台州": { province: "浙江", city: "台州" }, "湖州": { province: "浙江", city: "湖州" }, "丽水": { province: "浙江", city: "丽水" }, "衢州": { province: "浙江", city: "衢州" }, "舟山": { province: "浙江", city: "舟山" }, "义乌": { province: "浙江", city: "金华" }, "之江": { province: "浙江", city: "杭州" },
  "南京": { province: "江苏", city: "南京" }, "苏州": { province: "江苏", city: "苏州" }, "无锡": { province: "江苏", city: "无锡" }, "常州": { province: "江苏", city: "常州" }, "南通": { province: "江苏", city: "南通" }, "扬州": { province: "江苏", city: "扬州" }, "徐州": { province: "江苏", city: "徐州" }, "盐城": { province: "江苏", city: "盐城" }, "镇江": { province: "江苏", city: "镇江" }, "泰州": { province: "江苏", city: "泰州" }, "淮安": { province: "江苏", city: "淮安" }, "连云港": { province: "江苏", city: "连云港" }, "宿迁": { province: "江苏", city: "宿迁" }, "金陵": { province: "江苏", city: "南京" }, "姑苏": { province: "江苏", city: "苏州" },
  "成都": { province: "四川", city: "成都" }, "绵阳": { province: "四川", city: "绵阳" }, "德阳": { province: "四川", city: "德阳" }, "宜宾": { province: "四川", city: "宜宾" }, "南充": { province: "四川", city: "南充" }, "泸州": { province: "四川", city: "泸州" }, "达州": { province: "四川", city: "达州" }, "乐山": { province: "四川", city: "乐山" }, "自贡": { province: "四川", city: "自贡" }, "攀枝花": { province: "四川", city: "攀枝花" }, "凉山": { province: "四川", city: "凉山" }, "广安": { province: "四川", city: "广安" }, "遂宁": { province: "四川", city: "遂宁" }, "内江": { province: "四川", city: "内江" }, "资阳": { province: "四川", city: "资阳" }, "眉山": { province: "四川", city: "眉山" },
  "济南": { province: "山东", city: "济南" }, "青岛": { province: "山东", city: "青岛" }, "烟台": { province: "山东", city: "烟台" }, "潍坊": { province: "山东", city: "潍坊" }, "临沂": { province: "山东", city: "临沂" }, "济宁": { province: "山东", city: "济宁" }, "淄博": { province: "山东", city: "淄博" }, "菏泽": { province: "山东", city: "菏泽" }, "德州": { province: "山东", city: "德州" }, "泰安": { province: "山东", city: "泰安" }, "聊城": { province: "山东", city: "聊城" }, "威海": { province: "山东", city: "威海" }, "东营": { province: "山东", city: "东营" }, "日照": { province: "山东", city: "日照" }, "滨州": { province: "山东", city: "滨州" }, "枣庄": { province: "山东", city: "枣庄" }, "齐鲁": { province: "山东", city: "济南" },
  "郑州": { province: "河南", city: "郑州" }, "洛阳": { province: "河南", city: "洛阳" }, "南阳": { province: "河南", city: "南阳" }, "许昌": { province: "河南", city: "许昌" }, "周口": { province: "河南", city: "周口" }, "新乡": { province: "河南", city: "新乡" }, "商丘": { province: "河南", city: "商丘" }, "信阳": { province: "河南", city: "信阳" }, "驻马店": { province: "河南", city: "驻马店" }, "平顶山": { province: "河南", city: "平顶山" }, "开封": { province: "河南", city: "开封" }, "安阳": { province: "河南", city: "安阳" }, "焦作": { province: "河南", city: "焦作" }, "濮阳": { province: "河南", city: "濮阳" },
  "武汉": { province: "湖北", city: "武汉" }, "襄阳": { province: "湖北", city: "襄阳" }, "宜昌": { province: "湖北", city: "宜昌" }, "荆州": { province: "湖北", city: "荆州" }, "黄冈": { province: "湖北", city: "黄冈" }, "孝感": { province: "湖北", city: "孝感" }, "十堰": { province: "湖北", city: "十堰" }, "荆门": { province: "湖北", city: "荆门" }, "黄石": { province: "湖北", city: "黄石" }, "咸宁": { province: "湖北", city: "咸宁" }, "恩施": { province: "湖北", city: "恩施" }, "随州": { province: "湖北", city: "随州" }, "楚天": { province: "湖北", city: "武汉" },
  "长沙": { province: "湖南", city: "长沙" }, "岳阳": { province: "湖南", city: "岳阳" }, "常德": { province: "湖南", city: "常德" }, "衡阳": { province: "湖南", city: "衡阳" }, "株洲": { province: "湖南", city: "株洲" }, "郴州": { province: "湖南", city: "郴州" }, "湘潭": { province: "湖南", city: "湘潭" }, "永州": { province: "湖南", city: "永州" }, "邵阳": { province: "湖南", city: "邵阳" }, "益阳": { province: "湖南", city: "益阳" }, "娄底": { province: "湖南", city: "娄底" }, "怀化": { province: "湖南", city: "怀化" }, "湘西": { province: "湖南", city: "湘西" }, "张家界": { province: "湖南", city: "张家界" },
  "福州": { province: "福建", city: "福州" }, "厦门": { province: "福建", city: "厦门" }, "泉州": { province: "福建", city: "泉州" }, "漳州": { province: "福建", city: "漳州" }, "莆田": { province: "福建", city: "莆田" }, "龙岩": { province: "福建", city: "龙岩" }, "三明": { province: "福建", city: "三明" }, "南平": { province: "福建", city: "南平" }, "宁德": { province: "福建", city: "宁德" }, "海峡": { province: "福建", city: "福州" },
  "合肥": { province: "安徽", city: "合肥" }, "芜湖": { province: "安徽", city: "芜湖" }, "滁州": { province: "安徽", city: "滁州" }, "阜阳": { province: "安徽", city: "阜阳" }, "安庆": { province: "安徽", city: "安庆" }, "马鞍山": { province: "安徽", city: "马鞍山" }, "蚌埠": { province: "安徽", city: "蚌埠" }, "宿州": { province: "安徽", city: "宿州" }, "六安": { province: "安徽", city: "六安" }, "亳州": { province: "安徽", city: "亳州" }, "宣城": { province: "安徽", city: "宣城" }, "黄山": { province: "安徽", city: "黄山" },
  "西安": { province: "陕西", city: "西安" }, "榆林": { province: "陕西", city: "榆林" }, "咸阳": { province: "陕西", city: "咸阳" }, "宝鸡": { province: "陕西", city: "宝鸡" }, "渭南": { province: "陕西", city: "渭南" }, "汉中": { province: "陕西", city: "汉中" }, "延安": { province: "陕西", city: "延安" }, "安康": { province: "陕西", city: "安康" }, "三秦": { province: "陕西", city: "西安" },
  "石家庄": { province: "河北", city: "石家庄" }, "唐山": { province: "河北", city: "唐山" }, "保定": { province: "河北", city: "保定" }, "邯郸": { province: "河北", city: "邯郸" }, "沧州": { province: "河北", city: "沧州" }, "廊坊": { province: "河北", city: "廊坊" }, "邢台": { province: "河北", city: "邢台" }, "张家口": { province: "河北", city: "张家口" }, "承德": { province: "河北", city: "承德" }, "秦皇岛": { province: "河北", city: "秦皇岛" }, "衡水": { province: "河北", city: "衡水" }, "燕赵": { province: "河北", city: "石家庄" },
  "沈阳": { province: "辽宁", city: "沈阳" }, "大连": { province: "辽宁", city: "大连" }, "鞍山": { province: "辽宁", city: "鞍山" }, "锦州": { province: "辽宁", city: "锦州" }, "营口": { province: "辽宁", city: "营口" }, "丹东": { province: "辽宁", city: "丹东" }, "盘锦": { province: "辽宁", city: "盘锦" }, "葫芦岛": { province: "辽宁", city: "葫芦岛" },
  "哈尔滨": { province: "黑龙江", city: "哈尔滨" }, "大庆": { province: "黑龙江", city: "大庆" }, "齐齐哈尔": { province: "黑龙江", city: "齐齐哈尔" }, "牡丹江": { province: "黑龙江", city: "牡丹江" }, "佳木斯": { province: "黑龙江", city: "佳木斯" }, "绥化": { province: "黑龙江", city: "绥化" },
  "长春": { province: "吉林", city: "长春" }, "吉林市": { province: "吉林", city: "吉林" }, "延边": { province: "吉林", city: "延边" }, "四平": { province: "吉林", city: "四平" }, "通化": { province: "吉林", city: "通化" },
  "南昌": { province: "江西", city: "南昌" }, "赣州": { province: "江西", city: "赣州" }, "九江": { province: "江西", city: "九江" }, "宜春": { province: "江西", city: "宜春" }, "上饶": { province: "江西", city: "上饶" }, "吉安": { province: "江西", city: "吉安" }, "景德镇": { province: "江西", city: "景德镇" },
  "南宁": { province: "广西", city: "南宁" }, "柳州": { province: "广西", city: "柳州" }, "桂林": { province: "广西", city: "桂林" }, "玉林": { province: "广西", city: "玉林" }, "北海": { province: "广西", city: "北海" }, "八桂": { province: "广西", city: "南宁" },
  "昆明": { province: "云南", city: "昆明" }, "曲靖": { province: "云南", city: "曲靖" }, "大理": { province: "云南", city: "大理" }, "玉溪": { province: "云南", city: "玉溪" }, "丽江": { province: "云南", city: "丽江" }, "西双版纳": { province: "云南", city: "西双版纳" },
  "贵阳": { province: "贵州", city: "贵阳" }, "遵义": { province: "贵州", city: "遵义" }, "毕节": { province: "贵州", city: "毕节" }, "六盘水": { province: "贵州", city: "六盘水" },
  "太原": { province: "山西", city: "太原" }, "大同": { province: "山西", city: "大同" }, "长治": { province: "山西", city: "长治" }, "运城": { province: "山西", city: "运城" }, "临汾": { province: "山西", city: "临汾" }, "晋中": { province: "山西", city: "晋中" },
  "呼和浩特": { province: "内蒙古", city: "呼和浩特" }, "包头": { province: "内蒙古", city: "包头" }, "鄂尔多斯": { province: "内蒙古", city: "鄂尔多斯" }, "赤峰": { province: "内蒙古", city: "赤峰" }, "通辽": { province: "内蒙古", city: "通辽" },
  "乌鲁木齐": { province: "新疆", city: "乌鲁木齐" }, "伊犁": { province: "新疆", city: "伊犁" }, "喀什": { province: "新疆", city: "喀什" }, "克拉玛依": { province: "新疆", city: "克拉玛依" },
  "兰州": { province: "甘肃", city: "兰州" }, "天水": { province: "甘肃", city: "天水" }, "酒泉": { province: "甘肃", city: "酒泉" }, "张掖": { province: "甘肃", city: "张掖" }, "嘉峪关": { province: "甘肃", city: "嘉峪关" },
  "海口": { province: "海南", city: "海口" }, "三亚": { province: "海南", city: "三亚" },
  "银川": { province: "宁夏", city: "银川" }, "石嘴山": { province: "宁夏", city: "石嘴山" },
  "西宁": { province: "青海", city: "西宁" }, "海东": { province: "青海", city: "海东" },
  "拉萨": { province: "西藏", city: "拉萨" }
};

function standardizeProvince(input?: string): string {
  if (!input) return "";
  const clean = input.trim();
  if (PROVINCE_MAP[clean]) return PROVINCE_MAP[clean];
  for (const [key, val] of Object.entries(PROVINCE_MAP)) {
    if (clean.startsWith(key) || clean.includes(key)) {
      return val;
    }
  }
  return "";
}

function detectProvinceAndCity(ch: Channel): { province: string; city: string } | null {
  const cleanName = cleanChannelName(ch.name);
  // Skip national stations from central broadcaster
  if (/^(cctv|cgtn|cnr|中国之声|经济之声|音乐之声|经典音乐广播|中华之声|华夏之声|神州之声|民族之声|文艺之声|老年之声|中国国际广播|央视)/i.test(cleanName)) {
    return null;
  }

  // 1. Official QTFM match if qingtingId exists
  if (ch.qingtingId) {
    const qtfmMatch = qtfmStations.find(s => s.id === ch.qingtingId);
    if (qtfmMatch && qtfmMatch.province) {
      const p = standardizeProvince(qtfmMatch.province);
      if (p) return { province: p, city: qtfmMatch.city || "" };
    }
  }

  // 1b. Official Radio CN match if radioCnId exists
  if (ch.radioCnId) {
    const rcnMatch = radioCnStations.find(s => s.id === ch.radioCnId);
    if (rcnMatch && rcnMatch.province) {
      const p = standardizeProvince(rcnMatch.province);
      if (p) return { province: p, city: rcnMatch.city || "" };
    }
  }

  // 2. Official QTFM match by clean channel name
  const qtfmByName = qtfmStations.find(s => cleanChannelName(s.name) === cleanName);
  if (qtfmByName && qtfmByName.province) {
    const p = standardizeProvince(qtfmByName.province);
    if (p) return { province: p, city: qtfmByName.city || "" };
  }

  // 2b. Official Radio CN match by clean channel name
  const rcnByName = radioCnStations.find(s => cleanChannelName(s.name) === cleanName);
  if (rcnByName && rcnByName.province) {
    const p = standardizeProvince(rcnByName.province);
    if (p) return { province: p, city: rcnByName.city || "" };
  }

  // 3. Channel province field already specified
  if (ch.province && ch.province.trim()) {
    const p = standardizeProvince(ch.province);
    if (p) return { province: p, city: ch.city || "" };
  }

  // 4. Channel city field
  if (ch.city && ch.city.trim()) {
    const cleanCity = ch.city.replace(/市$/, "").trim();
    if (CITY_TO_PROVINCE[cleanCity]) {
      return { province: CITY_TO_PROVINCE[cleanCity].province, city: cleanCity };
    }
  }

  // 5. Name and alias analysis
  const fullText = [ch.name, ...(ch.alias || []), ch.description || ""].join(" ");

  // Match cities first (longer first)
  const sortedCities = Object.keys(CITY_TO_PROVINCE).sort((a, b) => b.length - a.length);
  for (const cName of sortedCities) {
    if (fullText.includes(cName)) {
      const match = CITY_TO_PROVINCE[cName];
      return { province: match.province, city: match.city };
    }
  }

  // Match provinces (longer first)
  const sortedProvinces = Object.keys(PROVINCE_MAP).sort((a, b) => b.length - a.length);
  for (const pName of sortedProvinces) {
    if (fullText.includes(pName)) {
      return { province: PROVINCE_MAP[pName], city: "" };
    }
  }

  return null;
}

function isInvalidLogo(l?: string): boolean {
  if (!l || l.trim() === "") return true;
  if (l.includes("unsplash.com")) return true;
  if (l.includes("gtimg.cn")) return true;
  return false;
}

function generateDefaultEpgId(name: string): string {
  if (!name) return "";
  // 1. Strip bitrate and resolution first
  let clean = stripBitrateAndResolution(name);
  
  // 2. Convert to lowercase
  clean = clean.toLowerCase();

  // 3. Remove spaces, hyphens, dots, underscores, braces, brackets, and common symbol noise
  clean = clean.replace(/[-_.\s※\(\)\[\]{\\}/]+/g, "");

  // 4. Custom matching for CCTV channels (CCTV-1, CCTV5+, CCTV-6电影, etc.)
  const cctvMatch = clean.match(/^cctv[-_]?(\d+)(\+)?/);
  if (cctvMatch) {
    const num = cctvMatch[1];
    const plus = cctvMatch[2] || "";
    return `cctv${num}${plus}`;
  }

  // 5. Remove quality/format words but ONLY if they are not the sole text.
  // Let's remove them safely. If we remove 'hd' from 'hbo hd', we want 'hbo'.
  // But if the word is exactly 'hd' or empty after removal, we fallback so we don't return empty.
  const noiseRegex = /(fhd|uhd|hd|sd|hevc|h265|h264|1080p|720p|4k|8k|高清|超清|标清|sdi|channel|tv)/g;
  let withoutNoise = clean.replace(noiseRegex, "");
  if (withoutNoise.trim().length > 0) {
    clean = withoutNoise;
  }

  // 6. Return lowercase alphanumeric/Chinese sequence, or fallback to normalized text if empty
  let processed = clean.trim();
  return processed || name.toLowerCase().trim();
}

interface DefaultAliasGroup {
  template: string;
  aliases: string[];
}

const loadedDefaultAliases: DefaultAliasGroup[] = [];

function loadDefaultAliases() {
  const filePath = path.join(DATA_DIR, "default_aliases.txt");
  if (fs.existsSync(filePath)) {
    try {
      const content = fs.readFileSync(filePath, "utf-8");
      const lines = content.split(/\r?\n/);
      loadedDefaultAliases.length = 0; // reset
      for (const rawLine of lines) {
        let line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        // strip vertical bars or other common garbage
        if (line.startsWith("|")) {
          line = line.substring(1).trim();
        }
        const parts = line.split(",").map((s) => s.trim()).filter(Boolean);
        if (parts.length > 0) {
          const template = parts[0];
          const aliases = Array.from(new Set([template, ...parts]));
          loadedDefaultAliases.push({ template, aliases });
        }
      }
      console.log(`[Aliases] Loaded ${loadedDefaultAliases.length} default channel alias templates.`);
    } catch (e) {
      console.error("[Aliases] Failed to load default_aliases.txt", e);
    }
  }
}

// Helper to look up if rawName matches any known template/alias and return standard name + list of all known aliases
function findAliasTemplate(rawName: string): { templateName: string; aliases: string[] } | null {
  const normRaw = normalizeChannelName(rawName);
  if (!normRaw) return null;
  for (const group of loadedDefaultAliases) {
    if (group.aliases.some(a => normalizeChannelName(a) === normRaw)) {
      return {
        templateName: group.template,
        aliases: group.aliases,
      };
    }
  }
  return null;
}

// Seed Data
const DEFAULT_GROUPS: Tag[] = [
  { id: "g_yangshi", name: "央视频道" },
  { id: "g_weishi", name: "卫视频道" },
  { id: "g_local", name: "地方频道" },
  { id: "g_other", name: "其它频道" }
];

const DEFAULT_CHANNELS: Channel[] = [];

const DEFAULT_SYNC_CONFIGS: SyncConfig[] = [
  {
    id: "sc-1",
    name: "APTV 广播电台全集 (GitHub)",
    url: "https://raw.githubusercontent.com/Kimentanm/aptv/master/m3u/radio.m3u",
    type: "m3u",
    autoSync: true,
    syncInterval: 12,
    status: "never",
    description: "APTV 社区维护的海量国内外广播电台流媒体源集合",
    category: "海量全集",
  },
  {
    id: "sc-fanmingming",
    name: "Fanmingming 全国广播电台 (GitHub)",
    url: "https://raw.githubusercontent.com/fanmingming/live/main/radio/m3u/index.m3u",
    type: "m3u",
    autoSync: true,
    syncInterval: 12,
    status: "never",
    description: "全国各省市综合广播、交通、音乐电台，自带官方高清台标与规范分类",
    category: "全国综合 / 省市广播",
  },
  {
    id: "sc-yuechan",
    name: "YueChan 央视与地方精选频道 (GitHub)",
    url: "https://raw.githubusercontent.com/YueChan/Live/main/IPTV.m3u",
    type: "m3u",
    autoSync: true,
    syncInterval: 12,
    status: "never",
    description: "精选央视频道、省市卫视及核心地方频道高可用线路",
    category: "央广 / 核心频道",
  },
  {
    id: "sc-huangsuming",
    name: "HuangSuMing 总台与地方广播 (GitHub)",
    url: "https://raw.githubusercontent.com/huangsuming/iptv/main/list/radio.txt",
    type: "m3u",
    autoSync: true,
    syncInterval: 12,
    status: "never",
    description: "中央人民广播电台总台频道与全国各主要省市地方广播电台汇编",
    category: "总台 / 地方广播",
  },
  {
    id: "sc-kaigecai",
    name: "Kaige-Cai 流行音乐网络电台 (GitHub)",
    url: "https://raw.githubusercontent.com/kaige-cai/live/main/radio.m3u",
    type: "m3u",
    autoSync: true,
    syncInterval: 12,
    status: "never",
    description: "包含华语流行、亚洲流行、欧美潮流与经典音乐网络电台",
    category: "流行音乐 / 网络电台",
  },
  {
    id: "sc-bbc-uk",
    name: "Free-TV 英国 BBC 广播精选 (GitHub)",
    url: "https://raw.githubusercontent.com/Free-TV/IPTV/master/playlists/playlist_uk.m3u8",
    type: "m3u",
    autoSync: true,
    syncInterval: 24,
    status: "never",
    description: "BBC Radio 1/2/3/4/6 Music 等 320kbps 高音质国际广播",
    category: "国际广播 / 经典",
  },
];

// Load Database from disk/SQLite
function loadData() {
  try {
    initSqlite();

    let legacyJsonFound = false;
    let parsed: any = null;

    // Check if the legacy json exists (initial transition or restored backup)
    if (fs.existsSync(DATA_FILE)) {
      console.log("[Migration] Found legacy/restored JSON data file. Loading and Syncing...");
      try {
        const content = fs.readFileSync(DATA_FILE, "utf-8");
        parsed = JSON.parse(content);
        legacyJsonFound = true;
      } catch (e: any) {
        console.error("[Migration Error] Failed to parse legacy JSON:", e.message || e);
      }
    }

    if (legacyJsonFound && parsed) {
      channels = parsed.channels || [];
      syncConfigs = parsed.syncConfigs || [];
      tags = parsed.tags || parsed.groups || [];
      epgSources = parsed.epgSources || [];
      if (parsed.adminPassword !== undefined) {
        adminPassword = parsed.adminPassword;
      }
      if (parsed.githubProxy !== undefined) {
        githubProxy = parsed.githubProxy;
      }
      if (parsed.geminiApiKey !== undefined) {
        geminiApiKey = parsed.geminiApiKey;
      }
      if (parsed.autoCreateChannel !== undefined) {
        autoCreateChannel = !!parsed.autoCreateChannel;
      }

      // Populate SQLite with this state
      saveData();

      // Rename DATA_FILE so we don't migrate on every start
      try {
        const bakPath = DATA_FILE + ".bak";
        if (fs.existsSync(bakPath)) {
          fs.unlinkSync(bakPath); // remove old bak if any
        }
        fs.renameSync(DATA_FILE, bakPath);
        console.log(`[Migration] Legacy JSON file archived to ${bakPath}`);
      } catch (err: any) {
        console.error("[Migration Error] Failed to archive legacy JSON file:", err.message);
      }
    } else {
      // Load directly from SQLite
      const loadedSettings = db.prepare("SELECT * FROM settings").all();
      for (const row of loadedSettings as any[]) {
        if (row.key === "adminPassword") adminPassword = row.value;
        if (row.key === "githubProxy") githubProxy = row.value;
        if (row.key === "geminiApiKey") geminiApiKey = row.value;
        if (row.key === "aiProvider") aiProvider = row.value;
        if (row.key === "openaiApiKey") openaiApiKey = row.value;
        if (row.key === "openaiBaseUrl") openaiBaseUrl = row.value;
        if (row.key === "openaiModel") openaiModel = row.value;
        if (row.key === "openrouterApiKey") openrouterApiKey = row.value;
        if (row.key === "openrouterModel") openrouterModel = row.value;
        if (row.key === "autoCreateChannel") autoCreateChannel = (row.value === "true" || row.value === "1");
        if (row.key === "streamUrlMatchRules") {
          try {
            const parsedRules = JSON.parse(row.value);
            if (Array.isArray(parsedRules) && parsedRules.length > 0) {
              streamUrlMatchRules = parsedRules
                .filter((r: any) => r && r.platform && r.pattern)
                .map((r: any) => ({
                  platform: r.platform,
                  label: r.label || r.platform,
                  enabled: r.enabled !== false,
                  pattern: String(r.pattern),
                  matchMode: r.matchMode === "suffix" ? "suffix" : "exact"
                }));
            }
          } catch (err: any) {
            console.warn("[Settings] streamUrlMatchRules 解析失败，使用默认规则:", err.message);
          }
        }
      }

      const loadedTags = db.prepare("SELECT * FROM tags ORDER BY sortOrder ASC").all();
      tags = loadedTags.map((g: any) => ({
        id: g.id,
        name: g.name
      }));

      const loadedSyncConfigs = db.prepare("SELECT * FROM sync_configs").all();
      syncConfigs = loadedSyncConfigs.map((sc: any) => ({
        id: sc.id,
        name: sc.name,
        url: sc.url,
        type: sc.type,
        autoSync: sc.autoSync === 1,
        syncInterval: sc.syncInterval,
        lastSynced: sc.lastSynced || undefined,
        status: sc.status || "never",
        message: sc.message || undefined,
        disabled: sc.disabled === 1,
        consecutiveFailures: sc.consecutiveFailures || 0,
        contentHash: sc.contentHash || undefined,
        description: sc.description || undefined,
        category: sc.category || undefined,
      }));

      // Auto-update obsolete YueChan URL in DB if present
      for (const sc of syncConfigs) {
        if (sc.url && sc.url.includes("YueChan/Live/main/Radio.m3u")) {
          sc.url = "https://raw.githubusercontent.com/YueChan/Live/main/IPTV.m3u";
          sc.name = "YueChan 央视与地方精选频道 (GitHub)";
          sc.description = "精选央视频道、省市卫视及核心地方频道高可用线路";
          sc.consecutiveFailures = 0;
          try {
            db.prepare("UPDATE sync_configs SET url = ?, name = ?, description = ?, consecutiveFailures = 0 WHERE id = ?")
              .run(sc.url, sc.name, sc.description, sc.id);
            console.log(`[DB Auto-Repair] Updated obsolete YueChan sync URL to ${sc.url}`);
          } catch (e: any) {
            console.error("[DB Auto-Repair Error] Failed to update YueChan URL:", e.message || e);
          }
        }
      }

      const loadedEpgSources = db.prepare("SELECT * FROM epg_sources").all();
      epgSources = loadedEpgSources.map((es: any) => ({
        id: es.id,
        name: es.name,
        url: es.url,
        active: es.active === 1,
        lastSynced: es.lastSynced || undefined,
        status: es.status || "never",
        message: es.message || undefined
      }));

      const dbChannels = db.prepare("SELECT * FROM channels ORDER BY sortOrder ASC").all();
      const dbSources = db.prepare("SELECT * FROM sources").all();
      const sourceMap = new Map<string, LiveSource[]>();
      
      for (const row of dbSources as any[]) {
        const src: LiveSource = {
          id: row.id,
          url: row.url,
          status: row.status || "unknown",
          latency: row.latency !== null ? row.latency : undefined,
          lastChecked: row.lastChecked || undefined,
          

        };
        if (!sourceMap.has(row.channelId)) {
          sourceMap.set(row.channelId, []);
        }
        sourceMap.get(row.channelId)!.push(src);
      }

      channels = dbChannels.map((ch: any) => {
        let groupIds: string[] = [];
        try {
          groupIds = JSON.parse(ch.tagIds || "[]");
        } catch {
          groupIds = ch.groupIds ? ch.tagIds.split(",") : [];
        }

        let alias: string[] = [];
        try {
          alias = JSON.parse(ch.alias || "[]");
        } catch {}

        let allStreamUrls: string[] = [];
        try {
          const parsedUrls = JSON.parse(ch.allStreamUrls || "[]");
          allStreamUrls = Array.isArray(parsedUrls) ? parsedUrls : [];
        } catch {
          allStreamUrls = typeof ch.allStreamUrls === "string" && ch.allStreamUrls.trim()
            ? ch.allStreamUrls.split(/[|,;\n]+/).map((s: string) => s.trim()).filter(Boolean)
            : [];
        }

        return refreshChannelDerivedFields({
          id: ch.id,
          name: ch.name,
          logo: ch.logo || "",
          tagIds: groupIds,
          groupIds,
          alias,
          epgId: ch.epgId || "",
          description: ch.description || "",
          province: ch.province || "",
          city: ch.city || "",
          category: ch.category || "",
          frequency: ch.frequency || "",
          gain: ch.gain || 1,
          disabled: Boolean(ch.disabled),
          qingtingId: ch.qingtingId || "",
          radioCnId: ch.radioCnId || "",
          ximalayaId: ch.ximalayaId || "",
          cnrId: ch.cnrId || "",
          platformCount: ch.platformCount || 0,
          streamCount: ch.streamCount || 0,
          allStreamUrls,
          sources: sourceMap.get(ch.id) || []
        });
      });

      // Auto-sanitize trailing commas, extra punctuation & auto-link qingtingId / radioCnId
      let cleanedCount = 0;
      let qingtingLinkedCount = 0;
      let radioCnLinkedCount = 0;
      const sanitizeChannelStmt = db.prepare("UPDATE channels SET name = ?, alias = ?, qingtingId = ?, radioCnId = ? WHERE id = ?");

      channels.forEach((ch) => {
        let modified = false;
        const cleanedName = cleanChannelName(ch.name);
        if (cleanedName && cleanedName !== ch.name) {
          ch.name = cleanedName;
          modified = true;
          cleanedCount++;
        }

        let cleanedAliases: string[] = [];
        if (Array.isArray(ch.alias)) {
          cleanedAliases = Array.from(new Set(
            ch.alias.map((a: string) => cleanChannelName(a)).filter(Boolean)
          ));
          if (JSON.stringify(cleanedAliases) !== JSON.stringify(ch.alias)) {
            ch.alias = cleanedAliases;
            modified = true;
          }
        } else if (typeof ch.alias === "string") {
          cleanedAliases = [cleanChannelName(ch.alias)].filter(Boolean);
          ch.alias = cleanedAliases;
          modified = true;
        }

        // Auto-link qingtingId from qtfm.csv if missing
        if (!ch.qingtingId) {
          const qtfmMatch = findQtfmStation(ch.name);
          if (qtfmMatch && qtfmMatch.id) {
            ch.qingtingId = qtfmMatch.id;
            modified = true;
            qingtingLinkedCount++;
          }
        }

        // Auto-link radioCnId from radio_cn_channels.csv if missing
        if (!ch.radioCnId) {
          const rcnMatch = findRadioCnStation(ch.name);
          if (rcnMatch && rcnMatch.id) {
            ch.radioCnId = rcnMatch.id;
            modified = true;
            radioCnLinkedCount++;
          }
        }

        if (modified) {
          try {
            sanitizeChannelStmt.run(ch.name, JSON.stringify(ch.alias), ch.qingtingId || "", ch.radioCnId || "", ch.id);
          } catch (e: any) {
            console.error(`[Sanitize Error] Failed to update channel ${ch.id}:`, e.message || e);
          }
        }
      });

      if (cleanedCount > 0 || qingtingLinkedCount > 0 || radioCnLinkedCount > 0) {
        console.log(`[Data Sanitize] Cleaned ${cleanedCount} channel names, auto-linked ${qingtingLinkedCount} QTFM IDs and ${radioCnLinkedCount} RadioCN IDs.`);
      }

      // Auto-repair composite tags (e.g. "双语台、音乐台" -> "双语台" and "音乐台")
      const compositeTags = tags.filter((t) => /[,;，；、/|\\+&\s]/.test(t.name));
      if (compositeTags.length > 0) {
        console.log(`[Data Sanitize] Found ${compositeTags.length} composite tags to split.`);
        const deleteTagStmt = db.prepare("DELETE FROM tags WHERE id = ?");
        const updateChannelTagsStmt = db.prepare("UPDATE channels SET tagIds = ? WHERE id = ?");

        compositeTags.forEach((compTag) => {
          const targetTagIds = resolveCategoryTagIds(compTag.name);

          channels.forEach((ch) => {
            const currentTagIds = ch.tagIds || ch.groupIds || [];
            if (currentTagIds.includes(compTag.id)) {
              const updatedTagIds = Array.from(new Set([
                ...currentTagIds.filter((id: string) => id !== compTag.id),
                ...targetTagIds,
              ]));
              ch.tagIds = updatedTagIds;
              ch.groupIds = updatedTagIds;

              try {
                updateChannelTagsStmt.run(JSON.stringify(updatedTagIds), ch.id);
              } catch (e: any) {
                console.error(`[Sanitize Error] Failed to update channel ${ch.id} tags:`, e.message || e);
              }
            }
          });

          tags = tags.filter((t) => t.id !== compTag.id);
          try {
            deleteTagStmt.run(compTag.id);
          } catch (e: any) {
            console.error(`[Sanitize Error] Failed to delete composite tag ${compTag.id}:`, e.message || e);
          }
        });

        saveData();
      }
    }

    // Auto seed default EPG / configs if SQLite was completely empty
    const hasChannels = db.prepare("SELECT COUNT(*) as count FROM channels").get() as { count: number };
    if (hasChannels.count === 0 && channels.length === 0) {
      console.log("[SQLite Seed] Entire database is empty. Seeding defaults...");
      channels = DEFAULT_CHANNELS;
      syncConfigs = DEFAULT_SYNC_CONFIGS;
      tags = DEFAULT_GROUPS;
      epgSources = [
        {
          id: "epg_fanmingming",
          name: "Fanmingming 高速公开 EPG XML 源",
          url: "https://live.fanmingming.com/e.xml",
          active: true,
          status: "never",
        },
        {
          id: "epg_51zmt",
          name: "51zmt 经典公开 EPG XML 源",
          url: "http://epg.51zmt.top:11111/e.xml",
          active: true,
          status: "never",
        }
      ];
      saveData();
    }

    // Run Migration: if groups collection or channel groupIds are missing
    let updated = false;
    if (tags.length === 0) {
      const uniqueCats = new Set<string>();
      channels.forEach((c: any) => {
        if (c.category) uniqueCats.add(c.category);
      });
      if (uniqueCats.size === 0) {
        tags = [...DEFAULT_GROUPS];
      } else {
        tags = Array.from(uniqueCats).map((catName) => ({
          id: "g_" + Math.random().toString(36).substring(2, 10),
          name: catName,
        }));
      }
      updated = true;
    }

    // Ensure all channels have groupIds array and map category safely without composite tags
    channels.forEach((c: any) => {
      if (!c.groupIds) {
        c.tagIds = [];
        c.groupIds = [];
        updated = true;
      }
      if (c.category) {
        const catTagIds = resolveCategoryTagIds(c.category);
        for (const tid of catTagIds) {
          if (!c.tagIds.includes(tid)) {
            c.tagIds.push(tid);
            if (!c.groupIds.includes(tid)) c.groupIds.push(tid);
            updated = true;
          }
        }
      }
      // Guarantee at least one group membership
      if (!c.tagIds || c.tagIds.length === 0) {
        let otherTag = tags.find((g) => g.id === "g_other" || g.name === "其它" || g.name === "其它频道");
        if (!otherTag) {
          otherTag = { id: "g_other", name: "其它" };
          tags.push(otherTag);
          updated = true;
        }
        c.tagIds = [otherTag.id];
        c.groupIds = [otherTag.id];
        updated = true;
      }
    });

    // Validate or Repair Channel EPG IDs to resolve generic duplicates like "hd", "1080p", "4k" or blank EPG IDs
    channels.forEach((c: any) => {
      const invalidGenericIds = ["hd", "sd", "fhd", "uhd", "hevc", "h265", "h264", "1080p", "720p", "4k", "8k", "高清", "超清", "标清", "sdi", "channel", "tv"];
      if (!c.epgId || c.epgId.trim().length === 0 || (typeof c.epgId === "string" && invalidGenericIds.includes(c.epgId.toLowerCase().trim()))) {
        const freshEpgId = generateDefaultEpgId(c.name);
        if (freshEpgId !== c.epgId) {
          console.log(`[Repair EPG ID] Repairing bad/duplicate epgId "${c.epgId}" for channel "${c.name}" -> "${freshEpgId}"`);
          c.epgId = freshEpgId;
          updated = true;
        }
      }
    });

    // Ensure all default/recommended GitHub radio sync sources exist in syncConfigs
    for (const defSync of DEFAULT_SYNC_CONFIGS) {
      const existing = syncConfigs.find(
        (sc) => sc.url === defSync.url || sc.id === defSync.id
      );
      if (!existing) {
        console.log(`[SyncConfig Init] Adding missing GitHub radio source: "${defSync.name}"`);
        syncConfigs.push({ ...defSync });
        updated = true;
      } else {
        if (existing.id === "sc-1" && existing.name === "範例 Radio GitHub 源") {
          existing.name = defSync.name;
          updated = true;
        }
        if (!existing.description && defSync.description) {
          existing.description = defSync.description;
          updated = true;
        }
        if (!existing.category && defSync.category) {
          existing.category = defSync.category;
          updated = true;
        }
      }
    }

    // Auto-repair & purge composite tags (e.g. "双语台、音乐台" -> "双语台" and "音乐台")
    const compositeTags = tags.filter((t) => /[,;，；、/|\\+&\s]/.test(t.name));
    if (compositeTags.length > 0) {
      console.log(`[Data Sanitize] Found ${compositeTags.length} composite tags to split and replace.`);
      compositeTags.forEach((compTag) => {
        const targetTagIds = resolveCategoryTagIds(compTag.name);

        channels.forEach((ch) => {
          const currentTagIds = ch.tagIds || ch.groupIds || [];
          if (currentTagIds.includes(compTag.id)) {
            const updatedTagIds = Array.from(new Set([
              ...currentTagIds.filter((id: string) => id !== compTag.id),
              ...targetTagIds,
            ]));
            ch.tagIds = updatedTagIds;
            ch.groupIds = updatedTagIds;
            updated = true;
          }
        });

        tags = tags.filter((t) => t.id !== compTag.id);
        updated = true;
      });
    }

    if (updated) {
      saveData();
    }

  } catch (error) {
    console.error("Failed to load Radio data from SQLite:", error);
    channels = DEFAULT_CHANNELS;
    syncConfigs = DEFAULT_SYNC_CONFIGS;
    tags = DEFAULT_GROUPS;
  }
}

// Save Database to SQLite disk
function saveData() {
  try {
    const syncDb = db.transaction(() => {
      // 1. Sync settings
      const insertSetting = db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)");
      insertSetting.run("adminPassword", adminPassword);
      insertSetting.run("githubProxy", githubProxy);
      insertSetting.run("geminiApiKey", geminiApiKey);
      insertSetting.run("aiProvider", aiProvider);
      insertSetting.run("openaiApiKey", openaiApiKey);
      insertSetting.run("openaiBaseUrl", openaiBaseUrl);
      insertSetting.run("openaiModel", openaiModel);
      insertSetting.run("openrouterApiKey", openrouterApiKey);
      insertSetting.run("openrouterModel", openrouterModel);
      insertSetting.run("autoCreateChannel", autoCreateChannel ? "true" : "false");
      insertSetting.run("streamUrlMatchRules", JSON.stringify(streamUrlMatchRules));

      // 2. Sync tags
      db.exec("DELETE FROM tags");
      const insertTag = db.prepare("INSERT INTO tags (id, name) VALUES (?, ?)");
      for (const g of tags) {
        insertTag.run(g.id, g.name);
      }

      // 3. Sync channels & sources
      db.exec("DELETE FROM channels");
      db.exec("DELETE FROM sources");

      const insertChannel = db.prepare("INSERT INTO channels (id, name, logo, tagIds, alias, epgId, description, province, city, category, frequency, gain, disabled, qingtingId, radioCnId, ximalayaId, cnrId, platformCount, streamCount, allStreamUrls) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
      const insertSource = db.prepare(`
        INSERT INTO sources (id, channelId, url, status, latency, lastChecked)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      for (const ch of channels) {
        refreshChannelDerivedFields(ch);
        insertChannel.run(
          ch.id,
          ch.name,
          ch.logo || "",
          JSON.stringify(ch.tagIds || []),
          JSON.stringify(ch.alias || []),
          ch.epgId || "",
          ch.description || "",
          ch.province || "",
          ch.city || "",
          ch.category || "",
          ch.frequency || "",
          ch.gain || 1,
          ch.disabled ? 1 : 0,
          ch.qingtingId || "",
          ch.radioCnId || "",
          ch.ximalayaId || "",
          ch.cnrId || "",
          ch.platformCount || 0,
          ch.streamCount || 0,
          JSON.stringify(ch.allStreamUrls || [])
        );

        if (ch.sources && ch.sources.length > 0) {
          for (const s of ch.sources) {
            insertSource.run(
          s.id,
          ch.id,
          s.url,
          s.status || "unknown",
          s.latency !== undefined ? s.latency : null,
          s.lastChecked || ""
        );
          }
        }
      }

      // 4. Sync sync_configs
      db.exec("DELETE FROM sync_configs");
      const insertSync = db.prepare(`
        INSERT INTO sync_configs (id, name, url, type, autoSync, syncInterval, lastSynced, status, message, disabled, consecutiveFailures, contentHash, description, category)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const sc of syncConfigs) {
        insertSync.run(
          sc.id,
          sc.name,
          sc.url,
          sc.type,
          sc.autoSync ? 1 : 0,
          sc.syncInterval,
          sc.lastSynced || "",
          sc.status || "never",
          sc.message || "",
          sc.disabled ? 1 : 0,
          sc.consecutiveFailures || 0,
          sc.contentHash || "",
          sc.description || "",
          sc.category || ""
        );
      }

      // 5. Sync epg_sources
      db.exec("DELETE FROM epg_sources");
      const insertEpg = db.prepare(`
        INSERT INTO epg_sources (id, name, url, active, lastSynced, status, message)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const epg of epgSources) {
        insertEpg.run(
          epg.id,
          epg.name,
          epg.url,
          epg.active ? 1 : 0,
          epg.lastSynced || "",
          epg.status || "never",
          epg.message || ""
        );
      }
    });

    syncDb();
  } catch (error) {
    console.error("Failed to save Radio data to SQLite:", error);
  }
}

// Automated Daily Backup of SQLite to prevent accidental data loss
function checkAndPerformDailyBackup() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const sqlitePath = path.join(DATA_DIR, "radio_sqlite.db");
    if (!fs.existsSync(sqlitePath)) {
      return; 
    }
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const dateStr = `${year}-${month}-${day}`;
    
    const backupDbName = `radio_data_sqlite_backup_${dateStr}.db`;
    const backupDbPath = path.join(DATA_DIR, backupDbName);
    
    if (!fs.existsSync(backupDbPath)) {
      console.log(`[Backup] Generating daily automated SQLite snapshot: ${backupDbName}`);
      fs.copyFileSync(sqlitePath, backupDbPath);

      // Generate a companion restorable legacy JSON file
      const backupJsonName = `radio_data_backup_${dateStr}.json`;
      const backupJsonPath = path.join(DATA_DIR, backupJsonName);
      if (!fs.existsSync(backupJsonPath)) {
        const backupJson = {
          tags,
          groups: tags,
          channels,
          syncConfigs,
          epgSources,
          adminPassword,
          githubProxy,
          backupMeta: {
            tag: "每日自动化快照",
            createdAt: new Date().toISOString(),
            type: "auto",
            compressed: true
          }
        };
        const rawJsonBuf = Buffer.from(JSON.stringify(backupJson, null, 2), "utf-8");
        const compressedBuf = zlib.gzipSync(rawJsonBuf, { level: 9 });
        fs.writeFileSync(backupJsonPath, JSON.stringify(backupJson, null, 2), "utf-8");
        
        // Also save a gzip compressed version for compact storage
        const backupGzPath = path.join(DATA_DIR, `radio_data_backup_${dateStr}.json.gz`);
        fs.writeFileSync(backupGzPath, compressedBuf);
      }
      
      cleanOldBackups();
    }
  } catch (err) {
    console.error("[Backup] Daily automated backup failed:", err);
  }
}

function cleanOldBackups() {
  try {
    const files = fs.readdirSync(DATA_DIR);
    const backupFiles = files
      .filter((f) => (f.startsWith("radio_data_backup_") || f.startsWith("radio_data_sqlite_backup_")) && 
                     (f.endsWith(".json") || f.endsWith(".json.gz") || f.endsWith(".gz") || f.endsWith(".db") || f.endsWith(".db.gz")))
      .sort(); // Sorting list ascends alphabetically
      
    if (backupFiles.length > 50) {
      const extraBackups = backupFiles.slice(0, backupFiles.length - 50);
      for (const fileToDelete of extraBackups) {
        fs.unlinkSync(path.join(DATA_DIR, fileToDelete));
        console.log(`[Backup] Deleted old backup: ${fileToDelete}`);
      }
    }
  } catch (err) {
    console.error("[Backup] Error cleaning up old backups:", err);
  }
}

loadDefaultAliases();
loadData();
checkAndPerformDailyBackup();




// URL Testing Engine
async function testSingleUrl(url: string, timeoutMs: number = 3000): Promise<{ status: "active" | "inactive"; latency: number }> {
  const startTime = Date.now();

  // Support RTSP stream checks using standard TCP port check
  if (url.startsWith("rtsp://")) {
    try {
      const withoutProtocol = url.substring(7);
      const slNameIndex = withoutProtocol.indexOf("/");
      const hostPortPart = slNameIndex === -1 ? withoutProtocol : withoutProtocol.substring(0, slNameIndex);
      
      const atIndex = hostPortPart.indexOf("@");
      const endpointPart = atIndex === -1 ? hostPortPart : hostPortPart.substring(atIndex + 1);
      
      let host = "";
      let port = 554; // default RTSP port
      
      if (endpointPart.startsWith("[")) {
        const closingBracket = endpointPart.indexOf("]");
        if (closingBracket !== -1) {
          host = endpointPart.substring(1, closingBracket);
          const remaining = endpointPart.substring(closingBracket + 1);
          if (remaining.startsWith(":")) {
            port = parseInt(remaining.substring(1), 10) || 554;
          }
        } else {
          host = endpointPart;
        }
      } else {
        const colonIndex = endpointPart.lastIndexOf(":");
        if (colonIndex !== -1) {
          host = endpointPart.substring(0, colonIndex);
          port = parseInt(endpointPart.substring(colonIndex + 1), 10) || 554;
        } else {
          host = endpointPart;
          port = 554;
        }
      }

      return new Promise((resolve) => {
        const socket = net.connect({
          host,
          port,
          timeout: timeoutMs
        }, () => {
          const latency = Date.now() - startTime;
          socket.destroy();
          resolve({ status: "active", latency });
        });

        socket.on("error", () => {
          socket.destroy();
          resolve({ status: "inactive", latency: Date.now() - startTime });
        });

        socket.on("timeout", () => {
          socket.destroy();
          resolve({ status: "inactive", latency: Date.now() - startTime });
        });
      });
    } catch (e) {
      return { status: "inactive", latency: Date.now() - startTime };
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // We send a HTTP fetch request. Many stream servers support HEAD and GET.
    // To be fast, we use GET with AbortController so we cancel after receiving headers or first chunk.
    const response = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
    });

    clearTimeout(timeoutId);
    
    // Check if the status code indicates streaming success (200 OK or 206 Partial Content)
    if (response.ok) {
      const latency = Date.now() - startTime;
      
      // Let's cancel the request body streaming immediately to save container bandwidth
      try {
        if (response.body) {
          const reader = response.body.getReader();
          await reader.cancel();
        }
      } catch (err) {
        // Safe stream cancellation ignore
      }

      return { status: "active", latency };
    } else {
      return { status: "inactive", latency: Date.now() - startTime };
    }
  } catch (err) {
    clearTimeout(timeoutId);
    return { status: "inactive", latency: Date.now() - startTime };
  }
}

// Thread-pool model for Concurrent Bulk Tests
async function runConcurrentTest(selectedSources: { id: string; channelId: string; url: string }[], concurrency = 8) {
  testStatus.status = "running";
  testStatus.total = selectedSources.length;
  testStatus.checked = 0;
  testStatus.results = [];

  const queue = [...selectedSources];

  const runWorker = async () => {
    while (queue.length > 0) {
      if (testStatus.status !== "running") break;
      const item = queue.shift();
      if (!item) continue;

      // Update in-flight status
      updateSourceDbStatus(item.channelId, item.id, "checking", undefined);

      const result = await testSingleUrl(item.url);

      updateSourceDbStatus(item.channelId, item.id, result.status, result.latency);

      testStatus.checked++;
      testStatus.results.push({
        id: item.id,
        channelId: item.channelId,
        url: item.url,
        status: result.status,
        latency: result.latency,
      });
    }
  };

  const pool = Array.from({ length: Math.min(concurrency, queue.length) }, runWorker);
  await Promise.all(pool);

  testStatus.status = "idle";
  saveData();
}

function updateSourceDbStatus(channelId: string, sourceId: string, status: "active" | "inactive" | "checking" | "unknown", latency?: number) {
  const channel = channels.find((c) => c.id === channelId);
  if (channel) {
    const source = channel.sources.find((s) => s.id === sourceId);
    if (source) {
      source.status = status;
      if (latency !== undefined) {
        source.latency = latency;
      }
      source.lastChecked = new Date().toISOString();
    }
  }
}

function ensureArray<T>(val: any): T[] {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  return [val];
}

function getText(node: any): string {
  if (!node) return "";
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (typeof node === "object") {
    if (node["#text"] !== undefined) return String(node["#text"]);
    if (node.text !== undefined) return String(node.text);
    for (const key in node) {
      if (typeof node[key] === "string" && key !== "lang") {
        return node[key];
      }
    }
  }
  return "";
}

function parseXmltvTime(timeStr: string): { dateStr: string, timeStr: string } {
  if (!timeStr) return { dateStr: "", timeStr: "" };
  const match = timeStr.trim().match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/);
  if (match) {
    const [_, y, m, d, hh, mm, ss] = match;
    return {
      dateStr: `${y}-${m}-${d}`,
      timeStr: `${hh}:${mm}`
    };
  }
  return { dateStr: "", timeStr: "" };
}

function getEpgCache(sourceId: string) {
  const cachePath = path.join(EPG_CACHE_DIR, `${sourceId}.json`);
  if (!fs.existsSync(cachePath)) return null;
  if (loadedEpgCaches[sourceId]) {
    return loadedEpgCaches[sourceId];
  }
  try {
    const data = fs.readFileSync(cachePath, "utf-8");
    loadedEpgCaches[sourceId] = JSON.parse(data);
    return loadedEpgCaches[sourceId];
  } catch (err) {
    console.error(`[EPG CACHE LOAD ERROR] for ${sourceId}:`, err);
    return null;
  }
}

function findMatchingEpgEntry(ch: Channel, channelMap: Record<string, { displayNames: string[], programs: any[] }>) {
  if (ch.epgId) {
    if (channelMap[ch.epgId]) return channelMap[ch.epgId];
    const foundKey = Object.keys(channelMap).find(k => k.toLowerCase() === ch.epgId.toLowerCase());
    if (foundKey) return channelMap[foundKey];
  }
  const chNameNorm = normalizeChannelName(ch.name);
  const aliasNorms = (ch.alias || []).map(a => normalizeChannelName(a)).filter(Boolean);
  for (const originalId of Object.keys(channelMap)) {
    const entry = channelMap[originalId];
    const originalIdNorm = normalizeChannelName(originalId);
    if (ch.epgId && originalIdNorm === normalizeChannelName(ch.epgId)) {
      return entry;
    }
    if (originalIdNorm === chNameNorm || aliasNorms.includes(originalIdNorm)) {
      return entry;
    }
    for (const disp of entry.displayNames) {
      const dispNorm = normalizeChannelName(disp);
      if (dispNorm === chNameNorm || aliasNorms.includes(dispNorm)) {
        return entry;
      }
    }
  }
  return null;
}

function escapeXml(unsafe: string): string {
  if (!unsafe) return "";
  return unsafe.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case "<": return "&lt;";
      case ">": return "&gt;";
      case "&": return "&amp;";
      case "'": return "&apos;";
      case "\"": return "&quot;";
      default: return c;
    }
  });
}

let geminiClient: GoogleGenAI | null = null;
let currentGeminiApiKey: string | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = geminiApiKey || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("服务器未配置 GEMINI_API_KEY，请在系统配置中设置");
  }
  if (!geminiClient || currentGeminiApiKey !== apiKey) {
    currentGeminiApiKey = apiKey;
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        }
      }
    });
  }
  return geminiClient;
}

import { HttpsProxyAgent } from "https-proxy-agent";

let openaiClient: OpenAI | null = null;
let currentOpenAiState = "";

function getOpenAiClient(baseUrl: string, apiKey: string): OpenAI {
  const stateKey = baseUrl + ":" + apiKey;
  if (!openaiClient || currentOpenAiState !== stateKey) {
    currentOpenAiState = stateKey;
    
    const proxyUrl = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
    
    openaiClient = new OpenAI({
      baseURL: baseUrl || undefined,
      apiKey: apiKey,
      httpAgent: proxyUrl ? new HttpsProxyAgent(proxyUrl) : undefined,
    } as any);
  }
  return openaiClient;
}

async function generateAIContent(prompt: string, schema: any, defaultModelGemini: string, defaultModelOpenAI: string) {
  if (aiProvider === "openai" || aiProvider === "openrouter") {
    const isOr = aiProvider === "openrouter";
    const key = isOr ? openrouterApiKey : openaiApiKey;
    let base = isOr ? openaiBaseUrl || "https://openrouter.ai/api/v1" : openaiBaseUrl;
    const model = (isOr ? openrouterModel : openaiModel) || defaultModelOpenAI;
    if (!key) throw new Error(`未配置 ${isOr ? 'OpenRouter' : 'OpenAI'} API Key`);
    
    const client = getOpenAiClient(base, key);
    const completion = await client.chat.completions.create({
      model: model,
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" }
    });
    
    return completion.choices[0]?.message?.content || "";
  } else {
    // Default to Gemini
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: defaultModelGemini,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: schema
      }
    });
    return response.text;
  }
}

const ipGeoCache = new Map<string, any>();

async function getClientIpGeo(ipString: string): Promise<{}> {
  return {};
}

function sortSourcesByGeo(sources: LiveSource[], clientProvince: string): LiveSource[] {
  if (!clientProvince) return sources;
  let filtered = [...sources];
  filtered.sort((a, b) => {
    let aScore = 0;
    let bScore = 0;






    return bScore - aScore;
  });
  return filtered;
}

async function fetchBufferWithFallback(urlStr: string, userAgent: string): Promise<{ buffer: Buffer; isGzipped: boolean }> {
  const downloadDirectly = (targetUrlStr: string, maxRedirects = 5): Promise<{ buffer: Buffer; isGzipped: boolean }> => {
    return new Promise((resolve, reject) => {
      if (maxRedirects < 0) {
        return reject(new Error("Too many redirects (max 5 redirects allowed)"));
      }
      try {
        const parsedUrl = new URL(targetUrlStr);
        const isHttps = parsedUrl.protocol === "https:";
        const httpClient = isHttps ? https : http;

        const headers: Record<string, string> = {
          "User-Agent": userAgent,
          "Accept-Encoding": "gzip, deflate, br",
          "Accept": "*/*"
        };

        const options: any = {
          method: "GET",
          headers,
          timeout: 45000,
        };

        if (isHttps) {
          options.rejectUnauthorized = false; // Bypass all certificate failures (expired, self-signed, host mismatch, etc.)
        }

        const req = httpClient.request(parsedUrl, options, (res) => {
          if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            const redirectUrl = new URL(res.headers.location, parsedUrl.href).href;
            console.log(`[EPG SYNC RECOVERY] Following redirect: ${targetUrlStr} -> ${redirectUrl}`);
            return downloadDirectly(redirectUrl, maxRedirects - 1).then(resolve).catch(reject);
          }

          if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
            return reject(new Error(`HTTP Error ${res.statusCode}`));
          }

          const chunks: Buffer[] = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("end", () => {
            const buffer = Buffer.concat(chunks);
            const contentEncoding = res.headers["content-encoding"] || "";
            const isGzipped = (
              targetUrlStr.toLowerCase().endsWith(".gz") ||
              contentEncoding.toLowerCase().includes("gzip") ||
              (buffer.length >= 2 && buffer[0] === 0x1f && buffer[1] === 0x8b)
            );
            resolve({ buffer, isGzipped });
          });
        });

        req.on("error", (err) => {
          reject(err);
        });

        req.on("timeout", () => {
          req.destroy();
          reject(new Error("EPG Sync request timeout (45s)"));
        });

        req.end();
      } catch (err) {
        reject(err);
      }
    });
  };

  if (urlStr.includes("YueChan/Live/main/Radio.m3u")) {
    urlStr = urlStr.replace("YueChan/Live/main/Radio.m3u", "YueChan/Live/main/IPTV.m3u");
  }

  try {
    const res = await fetch(urlStr, {
      headers: { "User-Agent": userAgent },
    });
    if (!res.ok) {
      throw new Error(`HTTP Error ${res.status}`);
    }
    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const contentEncoding = res.headers.get("content-encoding") || "";
    const isGzipped = (
      urlStr.toLowerCase().endsWith(".gz") ||
      contentEncoding.toLowerCase().includes("gzip") ||
      (buffer.length >= 2 && buffer[0] === 0x1f && buffer[1] === 0x8b)
    );
    return { buffer, isGzipped };
  } catch (fetchErr: any) {
    console.log(`[EPG SYNC] Standard fetch failed for ${urlStr}: ${fetchErr.message || fetchErr}. Attempting recovery via bypass direct fetch...`);
    try {
      return await downloadDirectly(urlStr);
    } catch (fallbackErr: any) {
      if ((urlStr.includes("github.com") || urlStr.includes("githubusercontent.com")) && !urlStr.includes("ghproxy")) {
        const ghproxyUrls = ["https://ghproxy.net/", "https://mirror.ghproxy.com/"];
        for (const proxy of ghproxyUrls) {
          try {
            console.log(`[EPG SYNC RECOVERY] Retrying via ${proxy}...`);
            let proxyUrl = proxy + urlStr;
            if (urlStr.includes("raw.githubusercontent.com")) {
               proxyUrl = proxy + urlStr.replace("raw.githubusercontent.com", "raw.githubusercontent.com"); // ghproxy handles it
            }
            return await downloadDirectly(proxyUrl);
          } catch (e: any) {
            console.error(`[EPG SYNC RECOVERY] Failed via ${proxy}: ${e.message}`);
          }
        }
      }
      console.error(`[EPG SYNC RECOVERY FAILED] ${urlStr}: ${fallbackErr.message || fallbackErr}`);
      throw new Error(fallbackErr.message || "Fetch failed");
    }
  }
}

async function performEpgSync(source: EpgSource): Promise<boolean> {
  try {
    let targetUrl = source.url;
    if (targetUrl.includes("github.com") && !targetUrl.includes("raw.githubusercontent.com") && !targetUrl.includes("/raw/")) {
      targetUrl = targetUrl
        .replace("github.com", "raw.githubusercontent.com")
        .replace("/blob/", "/");
    }
    if (githubProxy && (targetUrl.includes("github.com") || targetUrl.includes("githubusercontent.com"))) {
      const proxyPrefix = githubProxy.endsWith("/") ? githubProxy : `${githubProxy}/`;
      targetUrl = `${proxyPrefix}${targetUrl}`;
    }
    console.log(`[EPG SYNC] Fetching ${source.name} from: ${targetUrl}`);
    
    const { buffer, isGzipped } = await fetchBufferWithFallback(targetUrl, "Radio-Manager-EPG-Sync-Service");
                     
    let xmlText = "";
    if (isGzipped) {
      console.log(`[EPG SYNC] Detected Gzip compression for ${source.name}. Decompressing...`);
      try {
        const decompressed = zlib.gunzipSync(buffer);
        xmlText = decompressed.toString("utf-8");
      } catch (gzErr: any) {
        throw new Error(`Gzip decompression failed: ${gzErr.message}`);
      }
    } else {
      xmlText = buffer.toString("utf-8");
    }

    if (!xmlText.trim().startsWith("<?xml") && !xmlText.includes("<tv")) {
      throw new Error("Invalid EPG XML content, missing <tv> root");
    }
    console.log(`[EPG SYNC] Parsing XML of length ${xmlText.length}...`);
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: ""
    });
    const parsed = parser.parse(xmlText);
    const channelMap: Record<string, { displayNames: string[], programs: { start: string, stop: string, title: string, desc: string }[] }> = {};
    const channelsList = ensureArray(parsed?.tv?.channel);
    for (const ch of channelsList) {
      const originalId = (ch as any).id;
      if (!originalId) continue;
      const displayNamesList = ensureArray((ch as any)["display-name"]).map(d => getText(d).trim()).filter(Boolean);
      channelMap[originalId] = {
        displayNames: displayNamesList,
        programs: []
      };
    }
    const programmesList = ensureArray(parsed?.tv?.programme);
    for (const prog of programmesList) {
      const chId = (prog as any).channel;
      if (!chId) continue;
      const start = (prog as any).start || "";
      const stop = (prog as any).stop || "";
      const title = getText((prog as any).title);
      const desc = getText((prog as any).desc);
      if (!channelMap[chId]) {
        channelMap[chId] = { displayNames: [], programs: [] };
      }
      channelMap[chId].programs.push({ start, stop, title, desc });
    }
    if (!fs.existsSync(EPG_CACHE_DIR)) {
      fs.mkdirSync(EPG_CACHE_DIR, { recursive: true });
    }
    fs.writeFileSync(
      path.join(EPG_CACHE_DIR, `${source.id}.json`),
      JSON.stringify(channelMap, null, 2),
      "utf-8"
    );
    delete loadedEpgCaches[source.id]; // invalidate memory cache
    source.status = "success";
    source.lastSynced = new Date().toISOString();
    source.message = `同步成功，共导入 ${Object.keys(channelMap).length} 个频道节目源`;
    saveData();
    return true;
  } catch (error: any) {
    console.error(`[EPG SYNC ERROR] ${source.name}:`, error.message);
    source.status = "failed";
    source.message = error.message;
    source.lastSynced = new Date().toISOString();
    saveData();
    return false;
  }
}

// Synchronizer for M3U and TXT
async function performSync(config: SyncConfig, force = false) {
  try {
    // Process Github URL: converts github.com/user/repo/blob/branch/file to raw.githubusercontent.com
    let targetUrl = config.url;
    if (targetUrl.includes("github.com") && !targetUrl.includes("raw.githubusercontent.com")) {
      targetUrl = targetUrl
        .replace("github.com", "raw.githubusercontent.com")
        .replace("/blob/", "/");
    }

    // Apply GitHub Proxy if configured
    if (githubProxy && (targetUrl.includes("github.com") || targetUrl.includes("githubusercontent.com"))) {
      const proxyPrefix = githubProxy.endsWith("/") ? githubProxy : `${githubProxy}/`;
      targetUrl = `${proxyPrefix}${targetUrl}`;
    }

    console.log(`[SUBSCRIPTION SYNC] Fetching ${config.name} from: ${targetUrl}`);
    const { buffer } = await fetchBufferWithFallback(targetUrl, "Radio-Manager-Sync-Service");

    const content = buffer.toString("utf-8");

    // Track update status by computing md5 checksum
    const freshHash = crypto.createHash("md5").update(content).digest("hex");
    if (!force && config.contentHash && config.contentHash === freshHash) {
      console.log(`[SUBSCRIPTION SYNC] No update detected for ${config.name}. Content hash matches.`);
      config.status = "success";
      config.lastSynced = new Date().toISOString();
      config.message = "同步完成 (检测到内容无新变化)";
      config.consecutiveFailures = 0;
      saveData();
      return true;
    }

    let importedChannelsCount = 0;
    let importedSourcesCount = 0;

    if (config.type === "m3u" || content.includes("#EXTM3U")) {
      // Parse M3U
      const lines = content.split(/\r?\n/);
      let currentInfo: {
        name: string;
        logo: string;
        category: string;
        alias: string[];
        epgId: string;
      } | null = null;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (line.startsWith("#EXTINF:")) {
          // Parse #EXTINF Properties
          // Extended metadata extraction using dynamic regex
          const logoMatch = line.match(/tvg-logo="([^"]+)"/) || line.match(/logo="([^"]+)"/);
          const groupMatch = line.match(/group-title="([^"]+)"/);
          const epgMatch = line.match(/tvg-id="([^"]+)"/) || line.match(/epg-id="([^"]+)"/);
          
          const commaIndex = line.indexOf(",");
          let name = "未知频道";
          if (commaIndex !== -1) {
            name = line.substring(commaIndex + 1).trim();
          }
          name = stripBitrateAndResolution(name);

          currentInfo = {
            name,
            logo: logoMatch ? logoMatch[1] : "",
            category: groupMatch ? groupMatch[1] : "其它频道",
            alias: [name],
            epgId: epgMatch ? epgMatch[1] : generateDefaultEpgId(name),
          };
        } else if (line && !line.startsWith("#") && currentInfo) {
          // Play stream URL matching current channel
          const url = line;
          
          

          // Find or create correct Tag entities for this category (comma/semicolon split for many-to-many relationship)
          const catNames = currentInfo.category.split(/[,;，；、/|\\ ]+/).map((s: string) => s.trim()).filter(Boolean);
          if (catNames.length === 0) catNames.push("其它频道");
          
          const matchedGroupIds: string[] = [];
          for (const catName of catNames) {
            let existingGroup = tags.find(g => g.name.toLowerCase() === catName.toLowerCase());
            if (!existingGroup) {
              if (!autoCreateChannel) continue;
              existingGroup = {
                id: "g_" + Math.random().toString(36).substring(2, 10),
                name: catName,
              };
              tags.push(existingGroup);
              try {
                db.prepare("INSERT OR IGNORE INTO tags (id, name, type) VALUES (?, ?, ?)").run(existingGroup.id, existingGroup.name, "category");
              } catch (e) {}
            }
            if (existingGroup) matchedGroupIds.push(existingGroup.id);
          }

          // Find standard template/alias group from default aliases
          const stdInfo = findAliasTemplate(currentInfo!.name);
          const lookupName = stdInfo ? stdInfo.templateName : currentInfo!.name;

          // Find existing channel by name, standard template name, or any associated alias
          let channel = channels.find(
            (c) =>
              normalizeChannelName(c.name) === normalizeChannelName(lookupName) ||
              c.alias.some((a) => normalizeChannelName(a) === normalizeChannelName(lookupName)) ||
              (stdInfo && stdInfo.aliases.some(a => normalizeChannelName(c.name) === normalizeChannelName(a) || c.alias.some(ca => normalizeChannelName(ca) === normalizeChannelName(a))))
          );

          if (!channel) {
            if (!autoCreateChannel) {
              currentInfo = null; // reset
              continue;
            }
            const channelId = "ch_" + Math.random().toString(36).substring(2, 10);
            const cleanName = stdInfo ? stdInfo.templateName : currentInfo!.name;
            const cleanAliases = stdInfo 
              ? Array.from(new Set([cleanName, currentInfo!.name, ...stdInfo.aliases]))
              : currentInfo!.alias;

            channel = {
              id: channelId,
              name: cleanName,
              logo: currentInfo!.logo || "https://images.unsplash.com/photo-1598257006458-087169a1f08d?auto=format&fit=crop&w=48&h=48&q=80",
              tagIds: matchedGroupIds,
              groupIds: matchedGroupIds,
              alias: cleanAliases,
              epgId: currentInfo!.epgId,
              sources: [],
            };
            channels.push(channel);
            importedChannelsCount++;
          } else {
            // Auto pre-populate missing aliases from standard configuration
            
            if (stdInfo) {
              stdInfo.aliases.forEach(a => {
                if (!channel!.alias.includes(a)) {
                  channel!.alias.push(a);
                }
              });
            }
            if ((!channel.logo || isInvalidLogo(channel.logo)) && currentInfo?.logo && !isInvalidLogo(currentInfo.logo)) {
              channel.logo = currentInfo.logo;
            }

          }

          // Add source if URL not already there
          const existingSrc = channel.sources.find((s) => s.url === url);
          if (!existingSrc) {
            channel.sources.push({
              id: "src_" + Math.random().toString(36).substring(2, 10),
              url,
              status: "unknown" as "unknown",
            });
            importedSourcesCount++;
          }

          currentInfo = null; // reset
        }
      }
    } else {
      // Parse Custom TVBox TXT format
      // Category,#genre
      // Channel,url1
      // Channel2#电信,url2
      const lines = content.split(/\r?\n/);
      let currentCategory = "其它频道";

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;

        if (line.includes(",#genre")) {
          currentCategory = line.split(",")[0].trim();
        } else if (line.includes(",")) {
          const parts = line.split(",");
          const nameWithSpecs = parts[0].trim();
          const url = parts[1].trim();

          
          
          // Strip ISP and specifications from standard channel title
          let name = nameWithSpecs.split("#")[0].trim();
          name = stripBitrateAndResolution(name);

          // Resolve group
          const catNames = currentCategory.split(/[,;，；、/|\\ ]+/).map((s: string) => s.trim()).filter(Boolean);
          if (catNames.length === 0) catNames.push("其它频道");

          const matchedGroupIds: string[] = [];
          for (const catName of catNames) {
            let existingGroup = tags.find(g => g.name.toLowerCase() === catName.toLowerCase());
            if (!existingGroup) {
              if (!autoCreateChannel) continue;
              existingGroup = {
                id: "g_" + Math.random().toString(36).substring(2, 10),
                name: catName,
              };
              tags.push(existingGroup);
              try {
                db.prepare("INSERT OR IGNORE INTO tags (id, name, type) VALUES (?, ?, ?)").run(existingGroup.id, existingGroup.name, "category");
              } catch (e) {}
            }
            if (existingGroup) matchedGroupIds.push(existingGroup.id);
          }

          const stdInfo = findAliasTemplate(name);
          const lookupName = stdInfo ? stdInfo.templateName : name;

          let channel = channels.find(
            (c) =>
              normalizeChannelName(c.name) === normalizeChannelName(lookupName) ||
              c.alias.some((a) => normalizeChannelName(a) === normalizeChannelName(lookupName)) ||
              (stdInfo && stdInfo.aliases.some(a => normalizeChannelName(c.name) === normalizeChannelName(a) || c.alias.some(ca => normalizeChannelName(ca) === normalizeChannelName(a))))
          );

          if (!channel) {
            if (!autoCreateChannel) {
              continue;
            }
            const channelId = "ch_" + Math.random().toString(36).substring(2, 10);
            const cleanName = stdInfo ? stdInfo.templateName : name;
            const cleanAliases = stdInfo 
              ? Array.from(new Set([cleanName, name, ...stdInfo.aliases]))
              : [name];

            channel = {
              id: channelId,
              name: cleanName,
              logo: "https://images.unsplash.com/photo-1598257006458-087169a1f08d?auto=format&fit=crop&w=48&h=48&q=80",
              tagIds: matchedGroupIds,
              groupIds: matchedGroupIds,
              alias: cleanAliases,
              epgId: generateDefaultEpgId(cleanName),
              sources: [],
            };
            channels.push(channel);
            importedChannelsCount++;
          } else {
            
            if (stdInfo) {
              stdInfo.aliases.forEach(a => {
                if (!channel!.alias.includes(a)) {
                  channel!.alias.push(a);
                }
              });
            }

          }

          const existingSrc = channel.sources.find((s) => s.url === url);
          if (!existingSrc) {
            channel.sources.push({
              id: "src_" + Math.random().toString(36).substring(2, 10),
              url,
              status: "unknown" as "unknown",
            });
            importedSourcesCount++;
          }
        }
      }
    }

    config.contentHash = freshHash;
    config.status = "success";
    config.lastSynced = new Date().toISOString();
    config.message = `成功导入 ${importedChannelsCount} 个频道，${importedSourcesCount} 个新直播源`;
    config.consecutiveFailures = 0;
    saveData();
    return true;
  } catch (err: any) {
    config.consecutiveFailures = (config.consecutiveFailures || 0) + 1;
    config.status = "failed";
    config.lastSynced = new Date().toISOString();
    if (config.consecutiveFailures >= 3) {
      config.disabled = true;
      config.autoSync = false;
      config.message = `连续导入失败 ${config.consecutiveFailures} 次，已自动禁用: ${err.message || err}`;
    } else {
      config.message = `同步失败 (连续第 ${config.consecutiveFailures} 次失败): ${err.message || err}`;
    }
    saveData();
    return false;
  }
}


function calculateNextRun(startTime: string, intervalMinutes: number, lastRunStr: string | null): string {
  const now = new Date();
  let nextRunTime = new Date();
  
  if (startTime) {
    const [hours, minutes] = startTime.split(':').map(Number);
    nextRunTime.setHours(hours, minutes, 0, 0);
    
    // Ensure nextRunTime is strictly in the future (at least 5 seconds ahead of now)
    while (nextRunTime.getTime() <= now.getTime() + 5000) {
      if (intervalMinutes && intervalMinutes > 0) {
        nextRunTime.setTime(nextRunTime.getTime() + intervalMinutes * 60 * 1000);
      } else {
        nextRunTime.setDate(nextRunTime.getDate() + 1);
      }
    }
  } else if (intervalMinutes && intervalMinutes > 0) {
    if (lastRunStr) {
      nextRunTime = new Date(new Date(lastRunStr).getTime() + intervalMinutes * 60 * 1000);
      if (nextRunTime.getTime() <= now.getTime() + 5000) {
         nextRunTime = new Date(now.getTime() + intervalMinutes * 60 * 1000);
      }
    } else {
      nextRunTime = new Date(now.getTime() + intervalMinutes * 60 * 1000);
    }
  } else {
    nextRunTime.setDate(nextRunTime.getDate() + 1);
  }

  return nextRunTime.toISOString();
}

// In-memory mutex to ensure no cron job is triggered concurrently more than once
const runningCronJobIds = new Set<string>();

async function runCronJob(job: any) {
  if (runningCronJobIds.has(job.id)) {
    console.warn(`[Cron Scheduler] Job [${job.name || job.id}] is already running in background, skipping duplicate invocation.`);
    return;
  }

  runningCronJobIds.add(job.id);
  const nowStr = new Date().toISOString();
  
  // IMMEDIATELY calculate and advance nextRun before long-running async tasks,
  // preventing the 1-minute interval scheduler from double-triggering the same job!
  const nextRun = calculateNextRun(job.startTime, job.intervalMinutes, nowStr);
  db.prepare("UPDATE cron_jobs SET lastRun = ?, nextRun = ? WHERE id = ?").run(nowStr, nextRun, job.id);
  
  const insertLog = db.prepare("INSERT INTO cron_logs (id, jobId, runAt, status, message) VALUES (?, ?, ?, ?, ?)");
  const logId = Math.random().toString(36).substring(2, 10);
  
  try {
    if (job.id === "job_epg_sync") {
      let successCount = 0;
      const activeSources = epgSources.filter((s) => s.active);
      for (const source of activeSources) {
        const success = await performEpgSync(source);
        if (success) successCount++;
      }
      const qtfmRes = await syncAllQingtingEpgs();
      insertLog.run(logId, job.id, nowStr, "success", `成功同步 ${successCount}/${activeSources.length} 个 XMLTV EPG 源，以及 ${qtfmRes.successCount}/${qtfmRes.totalCount} 个 蜻蜓FM 频道 EPG`);
    } else if (job.id === "job_qtfm_epg_sync") {
      const qtfmRes = await syncAllQingtingEpgs();
      insertLog.run(logId, job.id, nowStr, "success", `成功同步 ${qtfmRes.successCount}/${qtfmRes.totalCount} 个 蜻蜓FM 频道 EPG 节目表`);
    } else if (job.id === "job_github_import") {
      let successCount = 0;
      const activeConfigs = syncConfigs.filter((c) => !c.disabled);
      for (const config of activeConfigs) {
        const success = await performSync(config);
        if (success) successCount++;
      }
      insertLog.run(logId, job.id, nowStr, "success", `成功同步 ${successCount}/${activeConfigs.length} 个 GitHub 订阅源`);
    } else if (job.id === "job_check_lines") {
      let targetSources: { id: string; channelId: string; url: string }[] = [];
      channels.forEach((channel) => {
        if (channel.disabled) return;
        channel.sources.forEach((source) => {
          targetSources.push({
            id: source.id,
            channelId: channel.id,
            url: source.url,
          });
        });
      });
      if (targetSources.length > 0) {
        if (testStatus.status === "running") {
          insertLog.run(logId, job.id, nowStr, "success", `检测任务已在前台运行中，已自动合并 (${targetSources.length} 条线路)`);
        } else {
          await runConcurrentTest(targetSources, 16);
          insertLog.run(logId, job.id, nowStr, "success", `成功检测了 ${targetSources.length} 个直播源线路`);
        }
      } else {
        insertLog.run(logId, job.id, nowStr, "success", "没有发现任何直播源可供检测");
      }
    } else if (job.id === "job_system_backup") {
      const nowD = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const timestamp = `${nowD.getFullYear()}${pad(nowD.getMonth() + 1)}${pad(nowD.getDate())}_${pad(nowD.getHours())}${pad(nowD.getMinutes())}${pad(nowD.getSeconds())}`;
      const filename = `radio_data_backup_auto_${timestamp}.json.gz`;
      
      const backupContent = {
        tags,
        groups: tags,
        channels,
        syncConfigs,
        epgSources,
        adminPassword,
        githubProxy,
        backupMeta: {
          tag: "定时任务自动备份",
          createdAt: nowD.toISOString(),
          type: "auto",
          compressed: true
        }
      };
      
      const filePath = path.join(DATA_DIR, filename);
      const rawJson = Buffer.from(JSON.stringify(backupContent, null, 2), "utf-8");
      const compressedGz = zlib.gzipSync(rawJson, { level: 9 });
      fs.writeFileSync(filePath, compressedGz);
      
      cleanOldBackups();
      insertLog.run(logId, job.id, nowStr, "success", `成功创建系统自动压缩备份: ${filename} (原 ${(rawJson.length / 1024).toFixed(1)} KB -> 压缩后 ${(compressedGz.length / 1024).toFixed(1)} KB)`);
    } else {
      insertLog.run(logId, job.id, nowStr, "failed", "未知的定时任务 ID");
    }
  } catch (err: any) {
    console.error(`[Cron Job Error] ${job.name || job.id}:`, err);
    insertLog.run(logId, job.id, nowStr, "failed", err.message || "执行失败");
  } finally {
    // Release job lock
    runningCronJobIds.delete(job.id);
  }
}

// Background Cron-like Scheduler to perform Scheduled Sync
let isSchedulerTicking = false;
setInterval(async () => {
  if (isSchedulerTicking) return;
  isSchedulerTicking = true;

  try {
    const now = new Date();
    
    // Periodically check and perform daily backups to prevent accidental loss
    checkAndPerformDailyBackup();

    // Run active cron jobs that reached their nextRun timestamp
    const jobs = db.prepare("SELECT * FROM cron_jobs WHERE active = 1").all() as any[];
    for (const job of jobs) {
      if (runningCronJobIds.has(job.id)) {
        continue;
      }
      if (!job.nextRun || new Date(job.nextRun) <= now) {
        console.log(`[Cron Scheduler] Triggering scheduled cron job: ${job.name}`);
        // Run in background without blocking scheduler loop
        runCronJob(job).catch((err) => {
          console.error(`[Cron Scheduler Execution Error]`, err);
        });
      }
    }
  } catch (e: any) {
    console.error("[Cron Scheduler Error]", e.message);
  } finally {
    isSchedulerTicking = false;
  }
}, 60 * 1000); // Check tasks every minute


// Express Setup Configuration
async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json({ limit: "200mb" }));

  // ==================== CRON JOBS ENDPOINTS ====================
  app.get("/api/cron-jobs", (req, res) => {
    try {
      const jobs = db.prepare("SELECT * FROM cron_jobs").all();
      res.json({ success: true, jobs });
    } catch (err: any) {
      res.status(500).json({ error: err.message || err });
    }
  });

  app.put("/api/cron-jobs/:id", (req, res) => {
    try {
      const { id } = req.params;
      const { startTime, intervalMinutes, active } = req.body;
      const nextRun = calculateNextRun(startTime, intervalMinutes, null);
      
      db.prepare("UPDATE cron_jobs SET startTime = ?, intervalMinutes = ?, active = ?, nextRun = ? WHERE id = ?")
        .run(startTime, intervalMinutes, active ? 1 : 0, nextRun, id);
        
      res.json({ success: true, message: "定时任务已更新" });
    } catch (err: any) {
      res.status(500).json({ error: err.message || err });
    }
  });

  app.get("/api/cron-jobs/:id/logs", (req, res) => {
    try {
      const { id } = req.params;
      const logs = db.prepare("SELECT * FROM cron_logs WHERE jobId = ? ORDER BY runAt DESC LIMIT 20").all(id);
      res.json({ success: true, logs });
    } catch (err: any) {
      res.status(500).json({ error: err.message || err });
    }
  });

  app.post("/api/cron-jobs/:id/run", async (req, res) => {
    try {
      const { id } = req.params;
      const job = db.prepare("SELECT * FROM cron_jobs WHERE id = ?").get(id) as any;
      if (!job) return res.status(404).json({ error: "Job not found" });
      
      if (runningCronJobIds.has(id)) {
        return res.json({ success: true, message: "该定时任务已在后台执行中，请稍候刷新日志" });
      }

      runCronJob(job).catch(e => console.error("[Manual Cron Run Error]", e));
      res.json({ success: true, message: "已在后台启动执行，请稍候查看日志" });
    } catch (err: any) {
      res.status(500).json({ error: err.message || err });
    }
  });


  // ==================== AUTHENTICATION ENDPOINTS (PUBLIC) ====================
  // Get current authentication protection status
  app.get("/api/auth/status", (req, res) => {
    res.json({ passwordSet: !!adminPassword });
  });

  // Verify management password (login)
  app.post("/api/auth/verify", (req, res) => {
    const { password } = req.body;
    if (!adminPassword || password === adminPassword) {
      res.json({ success: true });
    } else {
      res.status(401).json({ success: false, error: "密码不正确，请重新输入" });
    }
  });

  // Change or set a new password
  app.post("/api/auth/set-password", (req, res) => {
    const { oldPassword, newPassword } = req.body;
    
    // If password is already set, verify old password first
    if (adminPassword && oldPassword !== adminPassword) {
      return res.status(401).json({ success: false, error: "原密码不正确，无法更新密码" });
    }
    
    adminPassword = (newPassword || "").trim();
    saveData();
    res.json({ 
      success: true, 
      message: adminPassword ? "管理保护密码已设置成功！" : "管理保护密码已清空，系统已解除密码校验保护" 
    });
  });

  // ==================== SECURITY ACTION MIDDLEWARE ====================
  app.use((req, res, next) => {
    // 0. Only protect /api/ routes. Static assets and index.html must remain public.
    if (!req.path.startsWith("/api/")) {
      return next();
    }

    // 1. Skip paths that must always be public for TV playback players, external probes or login verification
    const isPublicPath = 
      req.path.startsWith("/api/export/") || 
      req.path.startsWith("/api/public/") || 
      req.path === "/api/epg/guide" || 
      req.path === "/api/sources/detect-ip" ||
      req.path === "/api/auth/status" ||
      req.path === "/api/auth/verify" ||
      req.path === "/api/sources/client-test-results" ||
      (req.path === "/api/channels" && req.method === "GET");
      
    if (isPublicPath) {
      return next();
    }

    // 2. If no admin password is set yet, bypass protection entirely
    if (!adminPassword) {
      return next();
    }

    // 3. Otherwise, check validation header
    const clientSecretHeader = req.headers["x-admin-password"];
    if (clientSecretHeader !== adminPassword) {
      return res.status(401).json({ 
        error: "Unauthorized: 您未提供管理密码或密码校验过期", 
        code: "AUTH_REQUIRED" 
      });
    }

    next();
  });

  // API Endpoints
  // Settings Endpoints
  app.get("/api/settings", (req, res) => {
    res.json({
      githubProxy, 
      autoCreateChannel, 
      aiProvider,
      geminiApiKey: geminiApiKey ? geminiApiKey.substring(0, 5) + "..." + geminiApiKey.slice(-4) : "",
      openaiApiKey: openaiApiKey ? openaiApiKey.substring(0, 5) + "..." + openaiApiKey.slice(-4) : "",
      openaiBaseUrl,
      openaiModel,
      openrouterApiKey: openrouterApiKey ? openrouterApiKey.substring(0, 5) + "..." + openrouterApiKey.slice(-4) : "",
      openrouterModel,
      streamUrlMatchRules,
      defaultStreamUrlMatchRules: DEFAULT_STREAM_URL_MATCH_RULES,
    });
  });

  app.post("/api/settings", (req, res) => {
    const { 
      githubProxy: proxy, 
      autoCreateChannel: autoCreate, 
      geminiApiKey: geminiKey,
      aiProvider: provider,
      openaiApiKey: openaiKey,
      openaiBaseUrl: openaiBase,
      openaiModel: oModel,
      openrouterApiKey: openrouterKey,
      openrouterModel: orModel,
      streamUrlMatchRules: rulesPayload
    } = req.body;
    if (proxy !== undefined) {
      githubProxy = (proxy || "").trim();
    }
    if (autoCreate !== undefined) {
      autoCreateChannel = !!autoCreate;
    }
    if (rulesPayload !== undefined) {
      try {
        const incoming = typeof rulesPayload === "string" ? JSON.parse(rulesPayload) : rulesPayload;
        if (Array.isArray(incoming)) {
          const normalized: StreamUrlMatchRule[] = [];
          for (const r of incoming) {
            if (!r || !r.platform) continue;
            const platform = ["qingtingId", "radioCnId", "ximalayaId", "cnrId"].includes(r.platform) ? r.platform : null;
            if (!platform) continue;
            const pattern = String(r.pattern || "").trim();
            if (!pattern) continue;
            try {
              new RegExp(pattern, "i");
            } catch {
              return res.status(400).json({ error: `平台 ${platform} 的正则表达式无效: ${pattern}` });
            }
            normalized.push({
              platform,
              label: r.label || platform,
              enabled: r.enabled !== false,
              pattern,
              matchMode: r.matchMode === "suffix" ? "suffix" : "exact"
            });
          }
          streamUrlMatchRules = normalized.length > 0 ? normalized : DEFAULT_STREAM_URL_MATCH_RULES.map((r) => ({ ...r }));
        }
      } catch (err: any) {
        return res.status(400).json({ error: "直播源匹配规则 JSON 解析失败: " + err.message });
      }
    }
    if (provider !== undefined) {
      aiProvider = provider;
    }
    if (openaiBase !== undefined) {
      openaiBaseUrl = openaiBase.trim();
    }
    if (oModel !== undefined) {
      openaiModel = oModel.trim();
    }
    if (orModel !== undefined) {
      openrouterModel = orModel.trim();
    }
    
    const applyKey = (keyName: string, val: any, setFn: (val: string) => void) => {
      if (val !== undefined) {
        if (val && !val.includes("...")) {
          setFn(val.trim());
        } else if (val === "") {
          setFn("");
        }
      }
    };
    
    applyKey('geminiApiKey', geminiKey, (v) => geminiApiKey = v);
    applyKey('openaiApiKey', openaiKey, (v) => openaiApiKey = v);
    applyKey('openrouterApiKey', openrouterKey, (v) => openrouterApiKey = v);

    saveData();
    res.json({ 
      success: true, 
      githubProxy, 
      autoCreateChannel, 
      aiProvider,
      geminiApiKey: geminiApiKey ? geminiApiKey.substring(0, 5) + "..." + geminiApiKey.slice(-4) : "",
      openaiApiKey: openaiApiKey ? openaiApiKey.substring(0, 5) + "..." + openaiApiKey.slice(-4) : "",
      openaiBaseUrl,
      openaiModel,
      openrouterApiKey: openrouterApiKey ? openrouterApiKey.substring(0, 5) + "..." + openrouterApiKey.slice(-4) : "",
      openrouterModel,
      streamUrlMatchRules,
      defaultStreamUrlMatchRules: DEFAULT_STREAM_URL_MATCH_RULES,
    });
  });

  // EPG Sources REST Endpoints
  app.get("/api/epg-sources", (req, res) => {
    res.json(epgSources);
  });

  app.post("/api/epg-sources", (req, res) => {
    const { name, url, active } = req.body;
    if (!name || !url) {
      return res.status(400).json({ error: "EPG名称和URL不能为空" });
    }
    const newSource: EpgSource = {
      id: "epg_" + Math.random().toString(36).substring(2, 10),
      name: name.trim(),
      url: url.trim(),
      active: active === undefined ? true : !!active,
      status: "never",
    };
    epgSources.push(newSource);
    saveData();
    res.json({ success: true, source: newSource });
  });

  app.put("/api/epg-sources/:id", (req, res) => {
    const { id } = req.params;
    const { name, url, active } = req.body;
    const source = epgSources.find((s) => s.id === id);
    if (!source) {
      return res.status(404).json({ error: "未找到该 EPG 源" });
    }
    if (name !== undefined) source.name = name.trim();
    if (url !== undefined) source.url = url.trim();
    if (active !== undefined) source.active = !!active;
    saveData();
    res.json({ success: true, source });
  });

  app.delete("/api/epg-sources/:id", (req, res) => {
    const { id } = req.params;
    const initialLen = epgSources.length;
    epgSources = epgSources.filter((s) => s.id !== id);
    if (epgSources.length === initialLen) {
      return res.status(404).json({ error: "EPG源不存在" });
    }
    // Delete cache file if exists
    try {
      const cachePath = path.join(EPG_CACHE_DIR, `${id}.json`);
      if (fs.existsSync(cachePath)) {
        fs.unlinkSync(cachePath);
      }
      delete loadedEpgCaches[id];
    } catch (_) {}
    saveData();
    res.json({ success: true });
  });

  app.post("/api/epg-sources/:id/sync", async (req, res) => {
    const { id } = req.params;
    const source = epgSources.find((s) => s.id === id);
    if (!source) {
      return res.status(404).json({ error: "未找到该 EPG 源" });
    }
    const success = await performEpgSync(source);
    res.json({ success, source });
  });

  app.post("/api/epg-sources/sync-all", async (req, res) => {
    let successCount = 0;
    const activeSources = epgSources.filter((s) => s.active);
    for (const source of activeSources) {
      const success = await performEpgSync(source);
      if (success) successCount++;
    }
    res.json({ success: true, count: activeSources.length, successCount });
  });

  // Tag & Group Endpoints
  app.get("/api/tags/stats", (req, res) => {
    const stats: Record<string, number> = {};
    tags.forEach(t => {
      stats[t.id] = channels.filter(c => (c.tagIds || c.groupIds || []).includes(t.id)).length;
    });
    res.json({
      total: tags.length,
      stats
    });
  });

  app.get("/api/tags", (req, res) => { res.json(tags); });
  app.get("/api/groups", (req, res) => { res.json(tags); });

  app.post("/api/tags", (req, res) => {
    const { name } = req.body;
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "标签名称不能为空" });
    }
    const cleanName = name.trim();
    const existing = tags.find((t) => t.name.toLowerCase() === cleanName.toLowerCase());
    if (existing) {
      return res.status(200).json(existing);
    }
    const isProv = ALL_STANDARD_PROVINCES.includes(cleanName);
    const newTag = {
      id: (isProv ? "g_prov_" : "g_") + Math.random().toString(36).substring(2, 10),
      name: cleanName
    };
    tags.push(newTag);
    try {
      db.prepare("INSERT OR IGNORE INTO tags (id, name, type) VALUES (?, ?, ?)").run(newTag.id, newTag.name, isProv ? "province" : "custom");
    } catch (_) {}
    saveData();
    res.status(201).json(newTag);
  });
  app.post("/api/groups", (req, res) => {
    const { name } = req.body;
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "分组名称不能为空" });
    }
    const cleanName = name.trim();
    const existing = tags.find((t) => t.name.toLowerCase() === cleanName.toLowerCase());
    if (existing) {
      return res.status(200).json(existing);
    }
    const isProv = ALL_STANDARD_PROVINCES.includes(cleanName);
    const newTag = {
      id: (isProv ? "g_prov_" : "g_") + Math.random().toString(36).substring(2, 10),
      name: cleanName
    };
    tags.push(newTag);
    try {
      db.prepare("INSERT OR IGNORE INTO tags (id, name, type) VALUES (?, ?, ?)").run(newTag.id, newTag.name, isProv ? "province" : "custom");
    } catch (_) {}
    saveData();
    res.status(201).json(newTag);
  });

  app.put("/api/tags/:id", (req, res) => {
    const { id } = req.params;
    const { name } = req.body;
    const tag = tags.find((t) => t.id === id);
    if (!tag) {
      return res.status(404).json({ error: "未找到该标签" });
    }
    if (name) tag.name = name;
    saveData();
    res.json(tag);
  });
  app.put("/api/groups/:id", (req, res) => {
    const { id } = req.params;
    const { name } = req.body;
    const tag = tags.find((t) => t.id === id);
    if (!tag) {
      return res.status(404).json({ error: "未找到该标签" });
    }
    if (name) tag.name = name;
    saveData();
    res.json(tag);
  });

  app.delete("/api/tags/:id", (req, res) => {
    const { id } = req.params;
    tags = tags.filter((t) => t.id !== id);
    channels.forEach((c) => {
      const channelTags = c.tagIds || c.groupIds || [];
      const filtered = channelTags.filter((tId) => tId !== id);
      c.tagIds = filtered;
      c.groupIds = filtered;
      if (filtered.length === 0) {
        let otherTag = tags.find((t) => t.id === "g_other" || t.name === "其它" || t.name === "其它频道");
        if (!otherTag) {
          otherTag = { id: "g_other", name: "其它" };
          tags.push(otherTag);
        }
        c.tagIds = [otherTag.id];
        c.groupIds = [otherTag.id];
      }
    });
    saveData();
    res.json({ success: true });
  });
  app.delete("/api/groups/:id", (req, res) => {
    const { id } = req.params;
    tags = tags.filter((t) => t.id !== id);
    channels.forEach((c) => {
      const channelTags = c.tagIds || c.groupIds || [];
      const filtered = channelTags.filter((tId) => tId !== id);
      c.tagIds = filtered;
      c.groupIds = filtered;
      if (filtered.length === 0) {
        let otherTag = tags.find((t) => t.id === "g_other" || t.name === "其它" || t.name === "其它频道");
        if (!otherTag) {
          otherTag = { id: "g_other", name: "其它" };
          tags.push(otherTag);
        }
        c.tagIds = [otherTag.id];
        c.groupIds = [otherTag.id];
      }
    });
    saveData();
    res.json({ success: true });
  });

  // Batch analyze and auto-tag channels with province name tags
  app.post("/api/channels/batch-province-tag", (req, res) => {
    try {
      const { channelIds, overwrite = false } = req.body;
      const targetList = Array.isArray(channelIds) && channelIds.length > 0
        ? channels.filter(c => channelIds.includes(c.id))
        : channels;

      let taggedCount = 0;
      const createdTags: string[] = [];
      const updatedDetails: { id: string; name: string; province: string; city: string; tag: string }[] = [];

      targetList.forEach(ch => {
        // Check if channel already has a province tag
        const existingProvinceTag = tags.find(t => 
          ALL_STANDARD_PROVINCES.includes(t.name) && 
          (ch.tagIds || ch.groupIds || []).includes(t.id)
        );

        if (existingProvinceTag && !overwrite) {
          return;
        }

        const detected = detectProvinceAndCity(ch);
        if (detected && detected.province) {
          // Find or create the province tag
          let pTag = tags.find(t => t.name === detected.province);
          if (!pTag) {
            pTag = {
              id: "g_prov_" + Math.random().toString(36).substring(2, 10),
              name: detected.province
            };
            tags.push(pTag);
            try {
              db.prepare("INSERT OR IGNORE INTO tags (id, name, type) VALUES (?, ?, ?)").run(pTag.id, pTag.name, "province");
            } catch (_) {}
            if (!createdTags.includes(detected.province)) {
              createdTags.push(detected.province);
            }
          }

          // Attach to channel tagIds and groupIds
          if (!ch.tagIds) ch.tagIds = [];
          if (!ch.groupIds) ch.groupIds = [];
          if (!ch.tagIds.includes(pTag.id)) ch.tagIds.push(pTag.id);
          if (!ch.groupIds.includes(pTag.id)) ch.groupIds.push(pTag.id);

          // Supplement channel province and city properties
          if (!ch.province || overwrite) {
            ch.province = detected.province;
          }
          if ((!ch.city || overwrite) && detected.city) {
            ch.city = detected.city;
          }

          taggedCount++;
          updatedDetails.push({
            id: ch.id,
            name: ch.name,
            province: detected.province,
            city: detected.city,
            tag: pTag.name
          });
        }
      });

      if (taggedCount > 0) {
        saveData();
      }

      res.json({
        success: true,
        total: targetList.length,
        taggedCount,
        createdTags,
        message: `省市台智能打标完成：共分析 ${targetList.length} 个电台，成功为 ${taggedCount} 个电台添加省名标签${createdTags.length > 0 ? `（自动创建新标签: ${createdTags.join("、")}）` : ""}。`,
        details: updatedDetails.slice(0, 50)
      });
    } catch (err: any) {
      console.error("[Batch Province Tag Error]", err);
      res.status(500).json({ error: err.message || "批量分析省市电台失败" });
    }
  });

  // Initialize all standard 34 Chinese province tags in database
  app.post("/api/tags/init-provinces", (req, res) => {
    try {
      let created = 0;
      const createdNames: string[] = [];
      ALL_STANDARD_PROVINCES.forEach(pName => {
        let exists = tags.find(t => t.name === pName);
        if (!exists) {
          const newTag = {
            id: "g_prov_" + Math.random().toString(36).substring(2, 10),
            name: pName
          };
          tags.push(newTag);
          try {
            db.prepare("INSERT OR IGNORE INTO tags (id, name, type) VALUES (?, ?, ?)").run(newTag.id, newTag.name, "province");
          } catch (_) {}
          created++;
          createdNames.push(pName);
        }
      });
      if (created > 0) {
        saveData();
      }
      res.json({
        success: true,
        created,
        createdNames,
        totalProvinceTags: ALL_STANDARD_PROVINCES.length,
        message: `全国 34 个省级行政区标签库初始化完毕，本次新增创建 ${created} 个省名标签。`
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "初始化省名标签库失败" });
    }
  });

  // Cleanup unused tags (tags with 0 channels, excluding protected ones)
  app.post("/api/tags/cleanup-unused", (req, res) => {
    try {
      const protectedTagNames = ["其它", "其它频道", "地方频道", "网络广播", "总台", "央视频道", "卫视频道"];
      const unusedTags = tags.filter(t => {
        if (t.id === "g_other" || protectedTagNames.includes(t.name)) return false;
        const count = channels.filter(c => (c.tagIds || c.groupIds || []).includes(t.id)).length;
        return count === 0;
      });

      const unusedIds = unusedTags.map(t => t.id);
      tags = tags.filter(t => !unusedIds.includes(t.id));

      if (unusedIds.length > 0) {
        saveData();
      }

      res.json({
        success: true,
        removedCount: unusedIds.length,
        removedTags: unusedTags.map(t => t.name),
        message: `成功清理 ${unusedIds.length} 个无频道关联的闲置标签。`
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "清理空标签失败" });
    }
  });

  app.get("/api/channels", async (req, res) => {
    const { status, only_active, full, all } = req.query;

    if (full === "true" || all === "true") {
      if (status === "active" || only_active === "true") {
        const filtered = channels.map((ch) => ({
          ...ch,
          sources: (ch.sources || []).filter((src) => src.status === "active")
        })).filter((ch) => ch.sources.length > 0);
        return res.json(filtered);
      } else if (status === "test" || status === "testable" || status === "active,unknown" || status === "active,untested") {
        const filtered = channels.map((ch) => ({
          ...ch,
          sources: (ch.sources || []).filter((src) => src.status === "active" || src.status === "unknown" || src.status === "checking")
        })).filter((ch) => ch.sources.length > 0);
        return res.json(filtered);
      }
      return res.json(channels);
    }

    



























    const results = channels.filter((ch) => !ch.disabled).map((ch) => {
      let list = ch.sources || [];

      if (status === "active" || only_active === "true") {
        list = list.filter((src) => src.status === "active");
      } else if (status === "test" || status === "testable" || status === "active,unknown" || status === "active,untested") {
        list = list.filter((src) => src.status === "active" || src.status === "unknown" || src.status === "checking");
      }

      list = getPlayableSources(list);

      return {
        ...ch,
        sources: list
      };
    }).filter((ch) => ch.sources.length > 0);

    res.json(results);
  });

  // Public query API: Channel query with pagination, tag filtering, searching, etc.
  app.get("/api/public/channels", (req, res) => {
    try {
      const page = Math.max(1, parseInt(String(req.query.page || 1)) || 1);
      const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.pageSize || 20)) || 20));
      const keyword = String(req.query.keyword || "").trim().toLowerCase();
      const tagId = String(req.query.tagId || "").trim();
      const tagName = String(req.query.tagName || "").trim().toLowerCase();
      const province = String(req.query.province || "").trim().toLowerCase();
      const city = String(req.query.city || "").trim().toLowerCase();
      const category = String(req.query.category || "").trim().toLowerCase();
      const status = String(req.query.status || "").trim().toLowerCase();

      // Filter from in-memory channels (exclude discontinued/disabled channels by default)
      let filtered = channels;
      if (req.query.includeDisabled !== "true") {
        filtered = filtered.filter(ch => !ch.disabled);
      }

      if (keyword) {
        filtered = filtered.filter(ch => 
          ch.name.toLowerCase().includes(keyword) || 
          (ch.alias && ch.alias.some(a => a.toLowerCase().includes(keyword)))
        );
      }

      if (tagId) {
        filtered = filtered.filter(ch => {
          const tIds = ch.tagIds || ch.groupIds || [];
          return tIds.includes(tagId);
        });
      }

      if (tagName) {
        const matchingTags = tags.filter(t => t.name.toLowerCase().includes(tagName));
        const matchingTagIds = matchingTags.map(t => t.id);
        filtered = filtered.filter(ch => {
          const tIds = ch.tagIds || ch.groupIds || [];
          return tIds.some(id => matchingTagIds.includes(id));
        });
      }

      if (province) {
        filtered = filtered.filter(ch => ch.province && ch.province.toLowerCase().includes(province));
      }

      if (city) {
        filtered = filtered.filter(ch => ch.city && ch.city.toLowerCase().includes(city));
      }

      if (category) {
        filtered = filtered.filter(ch => ch.category && ch.category.toLowerCase().includes(category));
      }

      if (status) {
        filtered = filtered.filter(ch => 
          ch.sources && ch.sources.some(s => s.status.toLowerCase() === status)
        );
      }

      const total = filtered.length;
      const totalPages = Math.ceil(total / pageSize);
      const startIdx = (page - 1) * pageSize;
      const paginatedData = filtered.slice(startIdx, startIdx + pageSize).map(ch => {
        return {
          id: ch.id,
          name: ch.name,
          logo: ch.logo || "",
          tagIds: ch.tagIds || ch.groupIds || [],
          alias: ch.alias || [],
          epgId: ch.epgId || "",
          description: ch.description || "",
          province: ch.province || "",
          city: ch.city || "",
          category: ch.category || "",
          frequency: ch.frequency || "",
          gain: ch.gain || 1,
          disabled: Boolean(ch.disabled),
          qingtingId: ch.qingtingId || "",
          radioCnId: ch.radioCnId || "",
          ximalayaId: ch.ximalayaId || "",
          cnrId: ch.cnrId || "",
          platformCount: ch.platformCount || 0,
          streamCount: ch.streamCount || 0,
          allStreamUrls: ch.allStreamUrls || [],
          sourcesCount: ch.sources ? ch.sources.length : 0
        };
      });

      res.json({
        success: true,
        page,
        pageSize,
        total,
        totalPages,
        data: paginatedData
      });
    } catch (err: any) {
      console.error("Public channels API error", err);
      res.status(500).json({ success: false, error: err.message || "Internal Server Error" });
    }
  });

  // Public query API: Get sources/play lines for a specific channel
  app.get("/api/public/channels/:id/sources", (req, res) => {
    try {
      const { id } = req.params;
      const status = String(req.query.status || "").trim().toLowerCase();

      const ch = channels.find(c => c.id === id);
      if (!ch) {
        return res.status(404).json({ success: false, error: "频道不存在" });
      }

      let srcList = ch.sources || [];
      if (status) {
        srcList = srcList.filter(s => s.status.toLowerCase() === status);
      }

      res.json({
        success: true,
        channelId: ch.id,
        channelName: ch.name,
        sources: srcList.map(s => ({
          id: s.id,
          url: s.url,
          status: s.status || "unknown",
          latency: s.latency,
          lastChecked: s.lastChecked
        }))
      });
    } catch (err: any) {
      console.error("Public sources API error", err);
      res.status(500).json({ success: false, error: err.message || "Internal Server Error" });
    }
  });

  app.get("/api/public/channels/:id/play-lines", (req, res) => {
    try {
      const { id } = req.params;
      const status = String(req.query.status || "").trim().toLowerCase();

      const ch = channels.find(c => c.id === id);
      if (!ch) {
        return res.status(404).json({ success: false, error: "频道不存在" });
      }

      let srcList = ch.sources || [];
      if (status) {
        srcList = srcList.filter(s => s.status.toLowerCase() === status);
      }

      res.json({
        success: true,
        channelId: ch.id,
        channelName: ch.name,
        sources: srcList.map(s => ({
          id: s.id,
          url: s.url,
          status: s.status || "unknown",
          latency: s.latency,
          lastChecked: s.lastChecked
        }))
      });
    } catch (err: any) {
      console.error("Public play-lines API error", err);
      res.status(500).json({ success: false, error: err.message || "Internal Server Error" });
    }
  });



  const translateTVAtlasName = (enName: string) => {
    let name = enName;
    
    // Translate "Voice of X" to "X之声"
    name = name.replace(/Voice of ([a-zA-Z一-龥\s]+)/gi, "$1之声");

    const dict: Record<string, string> = {
      "Anhui": "安徽", "Beijing": "北京", "Chongqing": "重庆", "Fujian": "福建", "Gansu": "甘肃",
      "Guangdong": "广东", "Guangxi": "广西", "Guizhou": "贵州", "Hainan": "海南", "Hebei": "河北",
      "Heilongjiang": "黑龙江", "Henan": "河南", "Hubei": "湖北", "Hunan": "湖南", "Inner Mongolia": "内蒙古",
      "Jiangsu": "江苏", "Jiangxi": "江西", "Jilin": "吉林", "Liaoning": "辽宁", "Ningxia": "宁夏",
      "Qinghai": "青海", "Shaanxi": "陕西", "Shandong": "山东", "Shanghai": "上海", "Shanxi": "山西",
      "Sichuan": "四川", "Tianjin": "天津", "Tibet": "西藏", "Xinjiang": "新疆", "Yunnan": "云南",
      "Zhejiang": "浙江", "Hong Kong": "香港", "Macau": "澳门", "Taiwan": "台湾", "China": "中国",
      
      "Guangzhou": "广州", "Shenzhen": "深圳", "Chengdu": "成都", "Hangzhou": "杭州", "Wuhan": "武汉",
      "Xi'an": "西安", "Suzhou": "苏州", "Nanjing": "南京", "Jinan": "济南", "Qingdao": "青岛",
      "Dalian": "大连", "Ningbo": "宁波", "Xiamen": "厦门", "Dongguan": "东莞", "Foshan": "佛山",
      "Harbin": "哈尔滨", "Changchun": "长春", "Shenyang": "沈阳", "Hefei": "合肥", "Fuzhou": "福州",
      "Zhengzhou": "郑州", "Changsha": "长沙", "Kunming": "昆明", "Wuxi": "无锡", "Quanzhou": "泉州",
      "Wenzhou": "温州", "Nantong": "南通", "Changzhou": "常州", "Xuzhou": "徐州", "Weifang": "潍坊",
      "Tangshan": "唐山", "Luoyang": "洛阳", "Yantai": "烟台", "Linyi": "临沂", "Baotou": "包头",
      "Hohhot": "呼和浩特", "Urumqi": "乌鲁木齐", "Lanzhou": "兰州", "Xining": "西宁", "Yinchuan": "银川",
      "Nanning": "南宁", "Guiyang": "贵阳", "Haikou": "海口", "Sanya": "三亚", "Guilin": "桂林",
      
      "People's Broadcasting Station": "人民广播电台",
      "Broadcasting Station": "广播电台",
      "Comprehensive Broadcasting": "综合广播",
      "Comprehensive Radio": "综合广播",
      "Traffic Broadcasting": "交通广播",
      "Traffic Radio": "交通广播",
      "Music Broadcasting": "音乐广播",
      "Music Radio": "音乐广播",
      "News Broadcasting": "新闻广播",
      "News Radio": "新闻广播",
      "Economic Broadcasting": "经济广播",
      "Economic Radio": "经济广播",
      "Life Broadcasting": "生活广播",
      "Life Radio": "生活广播",
      "Arts Broadcasting": "文艺广播",
      "Arts Radio": "文艺广播",
      "Literature and Art Radio": "文艺广播",
      "Literature and Arts Radio": "文艺广播",
      "Tourism Broadcasting": "旅游广播",
      "Tourism Radio": "旅游广播",
      "Story Broadcasting": "故事广播",
      "Story Radio": "故事广播",
      "Sports Broadcasting": "体育广播",
      "Sports Radio": "体育广播",
      "City Voice": "城市之声",
      "Voice": "之声",
      "Radio": "广播",
      "Broadcasting": "广播",
      "Audio": "音频",
      "Children's": "少儿",
      "Elderly": "老年",
      "Rural": "农村",
      "Traffic": "交通",
      "Music": "音乐",
      "News": "新闻",
      "Economic": "经济",
      "Life": "生活",
      "Arts": "文艺",
      "Story": "故事",
      "Tourism": "旅游",
      "Sports": "体育",
      "Comprehensive": "综合",
      "National": "民族",
      "City": "城市",
      "Metropolis": "都市",
      "Information": "资讯",
      "Education": "教育",
      "Finance": "财经",
      "Financial": "财经",
      "Classical": "古典",
      "Satellite TV": "卫视",
      "TV": "电视",
      "Channel": "频道"
    };

    const sortedKeys = Object.keys(dict).sort((a, b) => b.length - a.length);
    for (const key of sortedKeys) {
      name = name.replace(new RegExp(key, "gi"), dict[key]);
    }
    
    name = name.replace(/ of /gi, "");
    name = name.replace(/ /g, "");
    
    return name;
  };

  app.post("/api/channels/import-tvatlas", express.json({limit: '50mb'}), (req, res) => {
    try {
      const data = req.body;
      if (!Array.isArray(data)) {
        return res.status(400).json({ error: "Invalid data format. Expected a JSON array." });
      }

      let addedChannels = 0;
      let addedSources = 0;

      const tvAtlasGroup = tags.find(t => t.name === "TVAtlas") || { id: "g_tvatlas", name: "TVAtlas", sortOrder: tags.length };
      if (!tags.find(t => t.id === tvAtlasGroup.id)) {
        tags.push(tvAtlasGroup as any);
        const insertTag = db.prepare("INSERT OR REPLACE INTO tags (id, name, sortOrder) VALUES (?, ?, ?)");
        insertTag.run(tvAtlasGroup.id, tvAtlasGroup.name, (tvAtlasGroup as any).sortOrder || tags.length);
      }

      const insertChannel = db.prepare("INSERT INTO channels (id, name, tagIds, sortOrder, alias, epgId, description, province, city, category, frequency, gain) VALUES (?, ?, ?, ?, ?, '', '', '', '', '', '', 1)");
      const insertSource = db.prepare("INSERT INTO sources (id, channelId, url) VALUES (?, ?, ?)");

      db.transaction(() => {
        data.forEach((item: any) => {
          if (!item.name || !item.streams || !Array.isArray(item.streams)) return;

          let chId: string | null = null;
          
          // Match by URL first
          for (const streamUrl of item.streams) {
             const existingByUrl = channels.find(c => c.sources.some(s => s.url === streamUrl));
             if (existingByUrl) {
                chId = existingByUrl.id;
                break;
             }
          }

          const translatedName = translateTVAtlasName(item.name);

          // Match by name or translated name
          if (!chId) {
             const existingByName = channels.find(c => 
               c.name.toLowerCase() === item.name.toLowerCase() || 
               c.name === translatedName || 
               (c.alias && (c.alias.includes(item.name) || c.alias.includes(translatedName)))
             );
             if (existingByName) {
                chId = existingByName.id;
             }
          }

          if (!chId) {
            chId = "ch_" + Math.random().toString(36).substring(2, 10);
            const aliasArr = [item.name];
            const newCh = { id: chId, name: translatedName, groupIds: [tvAtlasGroup.id], logo: "", sources: [], alias: aliasArr, epgId: "" };
            channels.push(newCh as any);
            insertChannel.run(chId, translatedName, JSON.stringify([tvAtlasGroup.id]), channels.length, JSON.stringify(aliasArr));
            addedChannels++;
          } else {
             // If found, optionally add tag to existing channel
             const existingCh = channels.find(c => c.id === chId);
             if (existingCh) {
                 let tIds = existingCh.tagIds || existingCh.groupIds || [];
                 if (!tIds.includes(tvAtlasGroup.id)) {
                     tIds.push(tvAtlasGroup.id);
                     existingCh.tagIds = tIds;
                     existingCh.groupIds = tIds;
                     db.prepare("UPDATE channels SET tagIds = ? WHERE id = ?").run(JSON.stringify(tIds), chId);
                 }
             }
          }

          // Add streams
          item.streams.forEach((streamUrl: string) => {
            const ch = channels.find(c => c.id === chId);
            if (ch && !ch.sources.some(s => s.url === streamUrl)) {
              const srcId = "src_" + Math.random().toString(36).substring(2, 10);
              const newSrc = { id: srcId, channelId: chId, url: streamUrl, status: "unknown" as "unknown" as any, quality: 0, speed: 0, isAudioOnly: 1, sortOrder: ch.sources.length };
              ch.sources.push(newSrc);
              insertSource.run(srcId, chId, streamUrl);
              addedSources++;
            }
          });
        });
      })();

      res.json({ success: true, message: `Imported successfully. Added ${addedChannels} channels and ${addedSources} streams.` });
    } catch (err: any) {
      console.error("[TVAtlas Import Error]", err);
      res.status(500).json({ error: err.message });
    }
  });

async function fetchOnlineRadioBrowserLogos(name: string): Promise<Array<{ url: string; title: string; source: string; tags?: string }>> {
  const results: Array<{ url: string; title: string; source: string; tags?: string }> = [];
  try {
    const clean = name.replace(/(人民)?广播(电台)?/g, "").replace(/FM|AM|\d+\.?\d*/gi, "").trim();
    const query = clean || name;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch(`https://de1.api.radio-browser.info/json/stations/byname/${encodeURIComponent(query)}?limit=8`, {
      signal: controller.signal,
      headers: { "User-Agent": "RadioManager/1.0" }
    });
    clearTimeout(timeout);
    if (resp.ok) {
      const stations = await resp.json();
      if (Array.isArray(stations)) {
        for (const st of stations) {
          if (st.favicon && typeof st.favicon === "string" && st.favicon.startsWith("http")) {
            results.push({
              url: st.favicon,
              title: st.name || name,
              source: "Radio-Browser.info",
              tags: st.tags || ""
            });
          }
        }
      }
    }
  } catch (_) {
    // ignore network timeout/errors
  }
  return results;
}

  app.post("/api/channels/ai-enrich", async (req, res) => {
    try {
      const { name, currentData } = req.body;
      if (!name) {
        return res.status(400).json({ error: "频道名称不能为空" });
      }

      // 1. Check local preset library (qtfm.csv)
      const qtfmMatch = findQtfmStation(name);
      const onlineLogos = await fetchOnlineRadioBrowserLogos(name);

      let aiResult: any = null;
      let aiErrorMsg = "";

      try {
        const prompt = `你是一个专业的电视与广播电台元数据智能分析补全助手。
我提供了一个电台或电视频道名称，请深度分析并补全该频道的核心属性：
1. 电台/频道标准分类 (category)：必须精准。常用广播标准分类包括：交通台、音乐台、新闻资讯、经济台、文艺台、体育台、生活台、都市台、综合台、曲艺台、戏曲广播、故事广播、少儿广播、流行音乐、国际台、网络电台、央视频道、卫视频道、地方台等。
2. 推荐标签列表 (suggestedCategories)：所有适合该电台的分组与标签（数组）。
3. 频道台标图片 (logo)：请提供真实可用的官方/维基媒体/公开CDN台标图片直链 (PNG/JPG/SVG/WEBP)。
4. 候选台标列表 (logoCandidates)：提供尽可能多个公开可用的台标或相关高清图标直链。
5. 所属省份 (province) 与所属城市 (city)（若为中国省市广播）。
6. 电台频率 (frequency)（如 FM 101.7, FM 97.4, AM 648 等）。
7. 频道简短简介 (description)（1-2句精炼介绍）。
8. 别名与呼号 (alias)（如全称、英文名、呼号、历史曾用名等）。
9. EPG ID (epgId)（建议的拼音或标准英文标识）。

频道名称: ${name}
${currentData ? `当前已有信息:\n${JSON.stringify(currentData, null, 2)}` : ''}
${qtfmMatch ? `本地电台库先验参考信息:\n${JSON.stringify({ name: qtfmMatch.name, category: qtfmMatch.category, province: qtfmMatch.province, city: qtfmMatch.city, description: qtfmMatch.description, logo: qtfmMatch.logo }, null, 2)}` : ''}

请返回详细准确的信息。如果不确定某字段请留空，不要生造虚假数据。`;

        const schema = {
          type: Type.OBJECT,
          properties: {
            logo: { type: Type.STRING, description: "高质量公开可用的电台Logo图片直链 (PNG/SVG/JPG)" },
            logoCandidates: { type: Type.ARRAY, items: { type: Type.STRING }, description: "多个候选可用Logo图片直链" },
            category: { type: Type.STRING, description: "电台核心标准分类，如：交通台、音乐台、新闻资讯、经济台、都市台、文艺台、体育台、生活台、综合台、曲艺台、流行音乐等" },
            suggestedCategories: { type: Type.ARRAY, items: { type: Type.STRING }, description: "所有适合的电台分类与标签列表" },
            description: { type: Type.STRING, description: "该频道的简明描述 (1-2句话)" },
            province: { type: Type.STRING, description: "所属中国省份/直辖市（如 '北京', '上海', '广东'）" },
            city: { type: Type.STRING, description: "所属城市（如 '北京市', '广州市'）" },
            frequency: { type: Type.STRING, description: "FM/AM频率信息（如 'FM 97.4', 'FM 105.7 / AM 648'）" },
            alias: { type: Type.ARRAY, items: { type: Type.STRING }, description: "其他常见别名、呼号或英文名" },
            epgId: { type: Type.STRING, description: "推荐匹配的 EPG ID" }
          }
        };

        const result = await generateAIContent(prompt, schema, "gemini-2.5-flash", "gpt-4o-mini");
        if (result) {
          aiResult = JSON.parse(result);
        }
      } catch (aiErr: any) {
        console.warn("[AI Enrich Call Warning]", aiErr.message || aiErr);
        aiErrorMsg = aiErr.message || "AI生成未完成";
      }

      // Collect and assemble logo candidates
      const logoCandidates: string[] = [];
      if (qtfmMatch?.logo) logoCandidates.push(qtfmMatch.logo);
      if (aiResult?.logo) logoCandidates.push(aiResult.logo);
      if (Array.isArray(aiResult?.logoCandidates)) {
        aiResult.logoCandidates.forEach((l: string) => {
          if (l && typeof l === "string" && l.startsWith("http")) logoCandidates.push(l);
        });
      }
      onlineLogos.forEach(ol => {
        if (ol.url && !logoCandidates.includes(ol.url)) logoCandidates.push(ol.url);
      });

      const uniqueLogos = Array.from(new Set(logoCandidates.filter(Boolean)));

      // Collect categories
      const categorySet = new Set<string>();
      if (qtfmMatch?.category) categorySet.add(qtfmMatch.category);
      if (aiResult?.category) categorySet.add(aiResult.category);
      if (Array.isArray(aiResult?.suggestedCategories)) {
        aiResult.suggestedCategories.forEach((c: string) => {
          if (c && typeof c === "string") categorySet.add(c.trim());
        });
      }

      // Fallback category mapping if still empty
      if (categorySet.size === 0) {
        if (/音乐|music|song|hit/i.test(name)) categorySet.add("音乐台");
        else if (/交通|traffic/i.test(name)) categorySet.add("交通台");
        else if (/新闻|资讯|news/i.test(name)) categorySet.add("新闻资讯");
        else if (/经济|财经|finance/i.test(name)) categorySet.add("经济台");
        else if (/都市|城市|urban/i.test(name)) categorySet.add("都市台");
        else if (/文艺|文化|戏曲|曲艺/i.test(name)) categorySet.add("文艺台");
        else if (/体育|sports/i.test(name)) categorySet.add("体育台");
        else if (/生活|健康/i.test(name)) categorySet.add("生活台");
        else if (/综合|之声/i.test(name)) categorySet.add("综合台");
      }

      const suggestedCategories = Array.from(categorySet);
      const primaryCategory = aiResult?.category || qtfmMatch?.category || suggestedCategories[0] || "";

      // Assemble final enriched data
      const mergedData = {
        name: name,
        logo: uniqueLogos[0] || currentData?.logo || "",
        logoCandidates: uniqueLogos,
        category: primaryCategory,
        suggestedCategories: suggestedCategories,
        description: aiResult?.description || qtfmMatch?.description || currentData?.description || "",
        province: aiResult?.province || qtfmMatch?.province || currentData?.province || "",
        city: aiResult?.city || qtfmMatch?.city || currentData?.city || "",
        frequency: aiResult?.frequency || currentData?.frequency || (qtfmMatch ? "" : ""),
        alias: Array.from(new Set([
          ...(Array.isArray(aiResult?.alias) ? aiResult.alias : []),
          ...(qtfmMatch ? [qtfmMatch.name] : []),
          ...(currentData?.alias ? (Array.isArray(currentData.alias) ? currentData.alias : String(currentData.alias).split(',').map((s: string) => s.trim())) : [])
        ].filter(Boolean))),
        epgId: aiResult?.epgId || currentData?.epgId || generateDefaultEpgId(name),
        qingtingId: qtfmMatch?.id || currentData?.qingtingId || "",
        radioCnId: findRadioCnStation(name)?.id || currentData?.radioCnId || "",
        ximalayaId: aiResult?.ximalayaId || currentData?.ximalayaId || "",
        cnrId: aiResult?.cnrId || currentData?.cnrId || "",
        source: aiResult ? (qtfmMatch ? "AI + 本地电台库" : "AI 智能解析") : (qtfmMatch ? "本地电台知识库" : "智能推导"),
        warning: !aiResult && aiErrorMsg ? `AI 接口提示: ${aiErrorMsg}，已使用内置数据库推导` : undefined
      };

      res.json({ success: true, data: mergedData });
    } catch (err: any) {
      console.error("[AI Enrich Error]", err.message);
      res.status(500).json({ error: err.message || "AI 补全失败" });
    }
  });

  // Dedicated Logo search endpoint with preset knowledge base integration
  app.post("/api/channels/search-logos", async (req, res) => {
    try {
      const { name } = req.body;
      if (!name) return res.status(400).json({ error: "频道名称不能为空" });

      const presetMatches = searchPresetLogos(name, { limit: 12 });
      const qtfmMatch = findQtfmStation(name);
      const onlineLogos = await fetchOnlineRadioBrowserLogos(name);

      const candidates: Array<{ url: string; title: string; source: string; category?: string }> = [];
      const addedUrls = new Set<string>();

      // 1. High-precision curated preset database matches
      for (const pm of presetMatches) {
        if (!addedUrls.has(pm.logo)) {
          addedUrls.add(pm.logo);
          candidates.push({
            url: pm.logo,
            title: `${pm.name} (${pm.categoryLabel})`,
            source: "预置高清台标库",
            category: pm.categoryLabel
          });
        }
        if (pm.mirrorLogo && !addedUrls.has(pm.mirrorLogo)) {
          addedUrls.add(pm.mirrorLogo);
          candidates.push({
            url: pm.mirrorLogo,
            title: `${pm.name} (备用镜像)`,
            source: "预置镜像CDN",
            category: pm.categoryLabel
          });
        }
      }

      // 2. Local QTFM CSV match
      if (qtfmMatch?.logo && !addedUrls.has(qtfmMatch.logo)) {
        addedUrls.add(qtfmMatch.logo);
        candidates.push({
          url: qtfmMatch.logo,
          title: `${qtfmMatch.name} (官方Logo)`,
          source: "蜻蜓FM电台库",
          category: qtfmMatch.category || "电台"
        });
      }

      // 3. Online Radio Browser results
      onlineLogos.forEach(ol => {
        if (!addedUrls.has(ol.url)) {
          addedUrls.add(ol.url);
          candidates.push({
            url: ol.url,
            title: ol.title,
            source: ol.source
          });
        }
      });

      // 4. Try AI for additional high quality logo if needed
      if (candidates.length < 2 && (geminiApiKey || openaiApiKey || process.env.GEMINI_API_KEY)) {
        try {
          const prompt = `请提供广播电台/频道 "${name}" 的官方或公开高清台标 Logo 图片直链 URL（如维基百科、官方图片等）。返回 JSON 数组格式包含 logoCandidates。`;
          const schema = {
            type: Type.OBJECT,
            properties: {
              logoCandidates: { type: Type.ARRAY, items: { type: Type.STRING } }
            }
          };
          const result = await generateAIContent(prompt, schema, "gemini-2.5-flash", "gpt-4o-mini");
          if (result) {
            const parsed = JSON.parse(result);
            if (Array.isArray(parsed.logoCandidates)) {
              parsed.logoCandidates.forEach((u: string) => {
                if (u && typeof u === "string" && u.startsWith("http") && !addedUrls.has(u)) {
                  addedUrls.add(u);
                  candidates.push({
                    url: u,
                    title: `${name} 台标`,
                    source: "AI 知识库推荐"
                  });
                }
              });
            }
          }
        } catch (_) {}
      }

      res.json({ success: true, data: candidates });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "获取Logo失败" });
    }
  });

  // Dedicated Preset Logos exploration API (browse by category, search keyword)
  app.get("/api/channels/preset-logos", (req, res) => {
    try {
      const category = (req.query.category as string) || "all";
      const keyword = (req.query.keyword as string) || "";
      const limit = Math.min(Number(req.query.limit) || 120, 300);

      let results = PRESET_LOGOS;
      if (category && category !== "all") {
        results = results.filter(p => p.category === category);
      }
      if (keyword && keyword.trim()) {
        results = searchPresetLogos(keyword, { category: category === "all" ? undefined : category, limit });
      } else {
        results = results.slice(0, limit);
      }

      res.json({
        success: true,
        categories: PRESET_CATEGORIES,
        total: results.length,
        data: results
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "获取预置台标失败" });
    }
  });

  // Dedicated Category classification endpoint
  app.post("/api/channels/ai-category", async (req, res) => {
    try {
      const { name } = req.body;
      if (!name) return res.status(400).json({ error: "频道名称不能为空" });

      const qtfmMatch = findQtfmStation(name);
      const catSet = new Set<string>();
      if (qtfmMatch?.category) catSet.add(qtfmMatch.category);

      try {
        const prompt = `请对电台/广播频道 "${name}" 进行专业分类。从以下标准广播类型中选择最适合的主分类和所有适合的备选分类：交通台、音乐台、新闻资讯、经济台、都市台、文艺台、体育台、生活台、综合台、曲艺台、戏曲广播、故事广播、少儿广播、流行音乐、国际台、校园广播、网络电台。`;
        const schema = {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING, description: "主分类名称" },
            suggestedCategories: { type: Type.ARRAY, items: { type: Type.STRING }, description: "所有适合的分类标签" },
            reason: { type: Type.STRING, description: "分类理由" }
          }
        };
        const result = await generateAIContent(prompt, schema, "gemini-2.5-flash", "gpt-4o-mini");
        if (result) {
          const parsed = JSON.parse(result);
          if (parsed.category) catSet.add(parsed.category);
          if (Array.isArray(parsed.suggestedCategories)) {
            parsed.suggestedCategories.forEach((c: string) => catSet.add(c));
          }
        }
      } catch (_) {}

      // Fallback heuristics
      if (catSet.size === 0) {
        if (/音乐|music|song|hit/i.test(name)) catSet.add("音乐台");
        else if (/交通|traffic/i.test(name)) catSet.add("交通台");
        else if (/新闻|资讯|news/i.test(name)) catSet.add("新闻资讯");
        else if (/经济|财经|finance/i.test(name)) catSet.add("经济台");
        else if (/都市|城市|urban/i.test(name)) catSet.add("都市台");
        else if (/文艺|文化|戏曲|曲艺/i.test(name)) catSet.add("文艺台");
        else if (/体育|sports/i.test(name)) catSet.add("体育台");
        else if (/生活|健康/i.test(name)) catSet.add("生活台");
        else if (/综合|之声/i.test(name)) catSet.add("综合台");
        else catSet.add("其它频道");
      }

      const list = Array.from(catSet);
      res.json({ success: true, data: { category: list[0] || "综合台", suggestedCategories: list } });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "分类获取失败" });
    }
  });

  // Batch AI enrichment endpoint
  app.post("/api/channels/batch-ai-enrich", async (req, res) => {
    try {
      const { channelIds, fields = ["logo", "category", "description"] } = req.body;
      if (!Array.isArray(channelIds) || channelIds.length === 0) {
        return res.status(400).json({ error: "请提供要补全的频道 ID 列表" });
      }

      const targetChannels = channels.filter(c => channelIds.includes(c.id)).slice(0, 30);
      let updatedCount = 0;

      for (const ch of targetChannels) {
        const qtfmMatch = findQtfmStation(ch.name);
        let changed = false;

        // 补全缺失的平台 ID（本地电台库）
        if (!ch.qingtingId && qtfmMatch?.id) {
          ch.qingtingId = qtfmMatch.id;
          changed = true;
        }
        if (!ch.radioCnId) {
          const rcnMatch = findRadioCnStation(ch.name);
          if (rcnMatch?.id) {
            ch.radioCnId = rcnMatch.id;
            changed = true;
          }
        }

        // Fill missing logo from preset knowledge base or QTFM
        if (fields.includes("logo") && (!ch.logo || ch.logo.includes("unsplash") || ch.logo.includes("gtimg"))) {
          const presetMatch = findBestPresetLogo(ch.name);
          if (presetMatch?.logo) {
            ch.logo = presetMatch.logo;
            changed = true;
          } else if (qtfmMatch?.logo) {
            ch.logo = qtfmMatch.logo;
            changed = true;
          }
        }

        // Fill missing category / tags
        if (fields.includes("category") && (!ch.tagIds || ch.tagIds.length === 0 || ch.tagIds.includes("g_other"))) {
          const catName = qtfmMatch?.category || (/音乐|music/i.test(ch.name) ? "音乐台" : /交通/i.test(ch.name) ? "交通台" : /新闻/i.test(ch.name) ? "新闻资讯" : "综合台");
          let g = tags.find(t => t.name === catName);
          if (!g) {
            g = { id: "g_" + Math.random().toString(36).substring(2, 10), name: catName };
            tags.push(g);
          }
          ch.tagIds = [g.id];
          ch.groupIds = [g.id];
          ch.category = catName;
          changed = true;
        }

        // Fill missing description / province / city
        if (fields.includes("description") && !ch.description && qtfmMatch?.description) {
          ch.description = qtfmMatch.description;
          if (qtfmMatch.province) ch.province = qtfmMatch.province;
          if (qtfmMatch.city) ch.city = qtfmMatch.city;
          changed = true;
        }

        if (changed) updatedCount++;
      }

      saveData();
      res.json({ success: true, message: `成功完成 ${updatedCount} 个频道的智能元数据补全`, updatedCount });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "批量补全失败" });
    }
  });

  // 导出频道为 CSV（列结构与 radio_stations_*.csv 保持一致）
  app.get("/api/channels/export", (req, res) => {
    try {
      const headers = [
        "标准电台ID", "电台名称", "省份", "城市", "分类", "频率", "图标", "介绍",
        "蜻蜓FM_ID", "云听_ID", "喜马拉雅_ID", "央广网_ID",
        "平台数量", "直播流数量", "全部直播流地址", "别名"
      ];
      const escapeCell = (value: any) => {
        const text = value === undefined || value === null ? "" : String(value);
        return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
      };

      const lines: string[] = [headers.join(",")];
      for (const ch of channels) {
        refreshChannelDerivedFields(ch);
        lines.push([
          ch.id,
          ch.name,
          ch.province || "",
          ch.city || "",
          ch.category || "",
          ch.frequency || "",
          ch.logo || "",
          ch.description || "",
          ch.qingtingId || "",
          ch.radioCnId || "",
          ch.ximalayaId || "",
          ch.cnrId || "",
          ch.platformCount || 0,
          ch.streamCount || 0,
          (ch.allStreamUrls || []).join(" | "),
          (ch.alias || []).join(" | ")
        ].map(escapeCell).join(","));
      }

      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
      const csvContent = "\uFEFF" + lines.join("\r\n");
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="radio_stations_${stamp}.csv"`);
      res.send(csvContent);
    } catch (err: any) {
      res.status(500).json({ error: "导出频道 CSV 失败: " + (err.message || err) });
    }
  });

  app.post("/api/channels", (req, res) => {
    const { name, groupIds, category, logo, alias, epgId, description, province, city, frequency, gain, disabled, qingtingId, radioCnId, ximalayaId, cnrId } = req.body;
    const cleanName = cleanChannelName(name);
    if (!cleanName) {
      return res.status(400).json({ error: "频道名称为必填项" });
    }

    let resolvedGroupIds: string[] = [];
    if (groupIds && Array.isArray(groupIds) && groupIds.length > 0) {
      resolvedGroupIds = groupIds;
    } else if (category) {
      let g = tags.find((g) => g.name === category);
      if (!g) {
        g = { id: "g_" + Math.random().toString(36).substring(2, 10), name: category };
        tags.push(g);
      }
      resolvedGroupIds = [g.id];
    }

    if (resolvedGroupIds.length === 0) {
      let otherTag = tags.find((g) => g.id === "g_other" || g.name === "其它" || g.name === "其它频道");
      if (!otherTag) {
        otherTag = { id: "g_other", name: "其它" };
        tags.push(otherTag);
      }
      resolvedGroupIds = [otherTag.id];
    }

    const rawAliases = alias 
      ? (Array.isArray(alias) ? alias : String(alias).split(/[,;，；]/)) 
      : [cleanName];
    const cleanedAliases = Array.from(new Set(
      rawAliases.map((s: string) => cleanChannelName(s)).filter(Boolean)
    ));

    const resolvedQingtingId = qingtingId || findQtfmStation(cleanName)?.id || "";

    const newChannel: Channel = refreshChannelDerivedFields({
      id: "ch_" + Math.random().toString(36).substring(2, 10),
      name: cleanName,
      tagIds: resolvedGroupIds,
      groupIds: resolvedGroupIds,
      logo: logo || "https://images.unsplash.com/photo-1598257006458-087169a1f08d?auto=format&fit=crop&w=48&h=48&q=80",
      alias: cleanedAliases.length > 0 ? cleanedAliases : [cleanName],
      epgId: epgId || generateDefaultEpgId(cleanName),
      description: description || "",
      province: province || "",
      city: city || "",
      category: category || "",
      frequency: frequency || "",
      gain: gain !== undefined ? Number(gain) : 1,
      disabled: Boolean(disabled),
      qingtingId: resolvedQingtingId,
      radioCnId: radioCnId || findRadioCnStation(cleanName)?.id || "",
      ximalayaId: ximalayaId || "",
      cnrId: cnrId || "",
      sources: []
    });

    channels.push(newChannel);
    saveData();
    res.status(201).json(newChannel);
  });

  app.put("/api/channels/:id", (req, res) => {
    const { id } = req.params;
    const { name, groupIds, category, logo, alias, epgId, description, province, city, frequency, gain, disabled, qingtingId, radioCnId, ximalayaId, cnrId } = req.body;

    const channel = channels.find((c) => c.id === id);
    if (!channel) {
      return res.status(404).json({ error: "未找到该频道" });
    }

    if (name) {
      const cn = cleanChannelName(name);
      if (cn) channel.name = cn;
    }
    
    if (groupIds && Array.isArray(groupIds)) {
      channel.tagIds = groupIds;
      channel.groupIds = groupIds;
    } else if (category) {
      let g = tags.find((g) => g.name === category);
      if (!g) {
        g = { id: "g_" + Math.random().toString(36).substring(2, 10), name: category };
        tags.push(g);
      }
      channel.tagIds = [g.id];
      channel.groupIds = [g.id];
    }

    if (logo !== undefined) channel.logo = logo;
    if (alias !== undefined) {
      const rawAliases = Array.isArray(alias) ? alias : String(alias).split(/[,;，；]/);
      const cleaned = Array.from(new Set(
        rawAliases.map((s: string) => cleanChannelName(s)).filter(Boolean)
      ));
      channel.alias = cleaned.length > 0 ? cleaned : [channel.name];
    }
    if (epgId !== undefined) channel.epgId = epgId;
    if (description !== undefined) channel.description = description;
    if (province !== undefined) channel.province = province;
    if (city !== undefined) channel.city = city;
    if (category !== undefined) channel.category = category;
    if (frequency !== undefined) channel.frequency = frequency;
    if (gain !== undefined) channel.gain = gain;
    if (disabled !== undefined) channel.disabled = Boolean(disabled);
    if (qingtingId !== undefined) {
      channel.qingtingId = qingtingId;
    } else if (!channel.qingtingId) {
      channel.qingtingId = findQtfmStation(channel.name)?.id || "";
    }
    if (radioCnId !== undefined) {
      channel.radioCnId = radioCnId;
    } else if (!channel.radioCnId) {
      channel.radioCnId = findRadioCnStation(channel.name)?.id || "";
    }
    if (ximalayaId !== undefined) channel.ximalayaId = ximalayaId;
    if (cnrId !== undefined) channel.cnrId = cnrId;

    refreshChannelDerivedFields(channel);

    saveData();
    res.json(channel);
  });

  // Quick toggle channel disabled status (discontinued/active)
  app.post("/api/channels/:id/toggle-disabled", (req, res) => {
    const { id } = req.params;
    const channel = channels.find((c) => c.id === id);
    if (!channel) {
      return res.status(404).json({ error: "未找到该频道" });
    }

    channel.disabled = !channel.disabled;
    saveData();
    res.json({
      success: true,
      channel,
      message: channel.disabled ? `频道「${channel.name}」已标记为停播（不再导出）` : `频道「${channel.name}」已恢复正常播送`
    });
  });

  // Batch set channels disabled/discontinued status
  app.post("/api/channels/batch-set-disabled", (req, res) => {
    const { channelIds, disabled } = req.body;
    if (!Array.isArray(channelIds) || channelIds.length === 0) {
      return res.status(400).json({ error: "请提供要操作的频道 ID 列表" });
    }

    const targetDisabled = Boolean(disabled);
    let count = 0;
    channels.forEach((ch) => {
      if (channelIds.includes(ch.id)) {
        ch.disabled = targetDisabled;
        count++;
      }
    });

    saveData();
    res.json({
      success: true,
      count,
      disabled: targetDisabled,
      message: targetDisabled ? `已成功将 ${count} 个频道批量标记为停播` : `已成功将 ${count} 个频道批量恢复播送`
    });
  });

  app.delete("/api/channels/:id", (req, res) => {
    const { id } = req.params;
    const initialLength = channels.length;
    channels = channels.filter((c) => c.id !== id);

    if (channels.length === initialLength) {
      return res.status(404).json({ error: "未找到该频道" });
    }

    saveData();
    res.json({ success: true, message: "频道删除成功" });
  });

  // Batch delete channels
  app.post("/api/channels/batch-delete", (req, res) => {
    const { channelIds } = req.body;
    if (!Array.isArray(channelIds) || channelIds.length === 0) {
      return res.status(400).json({ error: "请提供要删除的频道 ID 列表" });
    }

    const initialLength = channels.length;
    channels = channels.filter((c) => !channelIds.includes(c.id));

    saveData();
    res.json({ success: true, count: initialLength - channels.length });
  });

  // Merge multiple channels
  app.post("/api/channels/merge", (req, res) => {
    const { channelIds, baseChannelId } = req.body;
    if (!Array.isArray(channelIds) || channelIds.length < 2) {
      return res.status(400).json({ error: "请提供至少两个要合并的频道 ID" });
    }

    const targetChannels = channels.filter(c => channelIds.includes(c.id));
    if (targetChannels.length < 2) {
      return res.status(400).json({ error: "未找到足够的待合并频道项目" });
    }

    // Determine base channel: if baseChannelId is provided and valid, use it; otherwise fallback to scoring
    let baseChannel = baseChannelId ? targetChannels.find(c => c.id === baseChannelId) : null;
    if (!baseChannel) {
      const getScore = (ch: typeof targetChannels[0]) => {
        let score = 0;
        if (ch.name && ch.name.trim().length > 0) score += 2;
        if (ch.logo && !isInvalidLogo(ch.logo)) score += 5;
        if (ch.epgId && ch.epgId.trim().length > 0 && !/^\d+$/.test(ch.epgId)) score += 3;
        if (ch.qingtingId && ch.qingtingId.trim().length > 0) score += 3;
        if (ch.radioCnId && ch.radioCnId.trim().length > 0) score += 3;
        if (ch.ximalayaId && ch.ximalayaId.trim().length > 0) score += 3;
        if (ch.cnrId && ch.cnrId.trim().length > 0) score += 3;
        if (ch.description && ch.description.trim().length > 0) score += 2;
        if (ch.tagIds && ch.tagIds.length > 0) score += ch.tagIds.length;
        if (ch.sources && ch.sources.length > 0) score += ch.sources.length * 2;
        if (ch.alias && ch.alias.length > 0) score += ch.alias.length;
        return score;
      };
      const sortedByCompleteness = [...targetChannels].sort((a, b) => getScore(b) - getScore(a));
      baseChannel = sortedByCompleteness[0];
    }

    const otherChannels = targetChannels.filter(c => c.id !== baseChannel.id);
    const baseName = baseChannel.name;

    // 1. 保留基础电台的有效数据；
    // 2. 其他电台的直播源合入（按 URL 去重并保留优化性能指标）
    const mergedSources: typeof baseChannel.sources = [];
    const addedUrls = new Set<string>();

    (baseChannel.sources || []).forEach(s => {
      if (s && s.url && s.url.trim()) {
        const cleanUrl = s.url.trim();
        if (!addedUrls.has(cleanUrl)) {
          addedUrls.add(cleanUrl);
          mergedSources.push({
            ...s,
            channelId: baseChannel.id,
            url: cleanUrl
          });
        }
      }
    });

    otherChannels.forEach(c => {
      (c.sources || []).forEach(s => {
        if (!s || !s.url || !s.url.trim()) return;
        const cleanUrl = s.url.trim();
        if (!addedUrls.has(cleanUrl)) {
          addedUrls.add(cleanUrl);
          mergedSources.push({
            ...s,
            id: s.id || ("src_" + Math.random().toString(36).substring(2, 10)),
            channelId: baseChannel.id,
            url: cleanUrl
          });
        } else {
          // 若已有同 URL 直播源，如其他源更优（active 或更低延迟）则进行更新
          const existingIdx = mergedSources.findIndex(x => x.url === cleanUrl);
          if (existingIdx !== -1) {
            const existing = mergedSources[existingIdx];
            if (existing.status !== "active" && s.status === "active") {
              mergedSources[existingIdx] = { ...s, channelId: baseChannel.id, url: cleanUrl };
            } else if (existing.status === s.status && s.latency && (!existing.latency || s.latency < existing.latency)) {
              mergedSources[existingIdx] = { ...s, channelId: baseChannel.id, url: cleanUrl };
            }
          }
        }
      });
    });

    baseChannel.sources = mergedSources;

    // 3. 其他电台只有在基础电台数据为空的情况下，才合入：
    // Logo: 仅在基础电台无有效 Logo 时合入
    if (isInvalidLogo(baseChannel.logo)) {
      const validOtherLogo = otherChannels.find(c => !isInvalidLogo(c.logo));
      if (validOtherLogo) {
        baseChannel.logo = validOtherLogo.logo;
      }
    }

    // EPG ID: 仅在基础电台无有效 EPG 时合入
    const isInvalidEpg = (e?: string) => !e || !e.trim() || /^\d+$/.test(e) || e.toLowerCase() === "null" || e.toLowerCase() === "undefined";
    if (isInvalidEpg(baseChannel.epgId)) {
      const validOtherEpg = otherChannels.find(c => !isInvalidEpg(c.epgId));
      if (validOtherEpg) {
        baseChannel.epgId = validOtherEpg.epgId;
      }
    }

    // 蜻蜓FM ID: 仅在基础电台为空时合入
    if (!baseChannel.qingtingId || !baseChannel.qingtingId.trim()) {
      const validOtherQtfm = otherChannels.find(c => c.qingtingId && c.qingtingId.trim());
      if (validOtherQtfm) {
        baseChannel.qingtingId = validOtherQtfm.qingtingId.trim();
      }
    }

    // Radio CN ID: 仅在基础电台为空时合入
    if (!baseChannel.radioCnId || !baseChannel.radioCnId.trim()) {
      const validOtherRadioCn = otherChannels.find(c => c.radioCnId && c.radioCnId.trim());
      if (validOtherRadioCn) {
        baseChannel.radioCnId = validOtherRadioCn.radioCnId.trim();
      }
    }

    // 喜马拉雅 / 央广网 ID: 仅在基础电台为空时合入
    const platformIdFields: Array<"ximalayaId" | "cnrId"> = ["ximalayaId", "cnrId"];
    for (const field of platformIdFields) {
      if (!baseChannel[field] || !String(baseChannel[field]).trim()) {
        const matchedOther = otherChannels.find(c => c[field] && String(c[field]).trim());
        if (matchedOther) {
          baseChannel[field] = String(matchedOther[field]).trim();
        }
      }
    }

    // 简介描述: 仅在基础电台为空时合入
    if (!baseChannel.description || !baseChannel.description.trim()) {
      const validOtherDesc = otherChannels.find(c => c.description && c.description.trim());
      if (validOtherDesc) {
        baseChannel.description = validOtherDesc.description.trim();
      }
    }

    // 省份: 仅在基础电台为空时合入
    if (!baseChannel.province || !baseChannel.province.trim()) {
      const validOtherProv = otherChannels.find(c => c.province && c.province.trim());
      if (validOtherProv) {
        baseChannel.province = validOtherProv.province.trim();
      }
    }

    // 城市: 仅在基础电台为空时合入
    if (!baseChannel.city || !baseChannel.city.trim()) {
      const validOtherCity = otherChannels.find(c => c.city && c.city.trim());
      if (validOtherCity) {
        baseChannel.city = validOtherCity.city.trim();
      }
    }

    // 分类: 仅在基础电台为空时合入
    if (!baseChannel.category || !baseChannel.category.trim()) {
      const validOtherCat = otherChannels.find(c => c.category && c.category.trim());
      if (validOtherCat) {
        baseChannel.category = validOtherCat.category.trim();
      }
    }

    // 频率: 仅在基础电台为空时合入
    if (!baseChannel.frequency || !baseChannel.frequency.trim()) {
      const validOtherFreq = otherChannels.find(c => c.frequency && c.frequency.trim());
      if (validOtherFreq) {
        baseChannel.frequency = validOtherFreq.frequency.trim();
      }
    }

    // 增益: 仅在基础电台为默认 1 或未设置时合入其他电台的定制增益
    if (baseChannel.gain === undefined || baseChannel.gain === null || baseChannel.gain === 1) {
      const validOtherGain = otherChannels.find(c => c.gain !== undefined && c.gain !== null && c.gain !== 1);
      if (validOtherGain) {
        baseChannel.gain = validOtherGain.gain;
      }
    }

    // 分组/标签: 仅在基础电台无分组时合入
    if ((!baseChannel.tagIds || baseChannel.tagIds.length === 0) && (!baseChannel.groupIds || baseChannel.groupIds.length === 0)) {
      const validOtherTags = otherChannels.find(c => (c.tagIds && c.tagIds.length > 0) || (c.groupIds && c.groupIds.length > 0));
      if (validOtherTags) {
        const mergedTagIds = validOtherTags.tagIds || validOtherTags.groupIds || [];
        baseChannel.tagIds = [...mergedTagIds];
        baseChannel.groupIds = [...mergedTagIds];
      }
    }

    // 别名: 将被合并电台的名称和别名并入基础电台的别名列表中（排除基础电台名称自身）
    const aliasSet = new Set<string>(baseChannel.alias || []);
    otherChannels.forEach(c => {
      if (c.name && c.name.trim() !== baseName) {
        aliasSet.add(c.name.trim());
      }
      if (c.alias && Array.isArray(c.alias)) {
        c.alias.forEach(a => {
          if (a && a.trim() && a.trim() !== baseName) {
            aliasSet.add(a.trim());
          }
        });
      }
    });
    aliasSet.delete(baseName);
    baseChannel.alias = Array.from(aliasSet);

    // 从数据库和内存列表中移除其余电台
    const otherIdsToMerge = otherChannels.map(c => c.id);
    channels = channels.filter(c => !otherIdsToMerge.includes(c.id));

    saveData();

    res.json({
      success: true,
      message: `成功合并 ${targetChannels.length} 个电台。以 [${baseChannel.name}] 作为基础电台，保留其有效信息，并合入了全部直播源（当前共 ${baseChannel.sources.length} 条播放源），其他电台名称已作为别名合入。`,
      primaryChannel: baseChannel
    });
  });

  // Batch update channel groups / tags
  app.post(["/api/channels/batch-groups", "/api/channels/batch-tags"], (req, res) => {
    const { channelIds, groupIds, mode } = req.body;
    if (!Array.isArray(channelIds) || channelIds.length === 0) {
      return res.status(400).json({ error: "请提供目标频道 ID 列表" });
    }
    if (!Array.isArray(groupIds)) {
      return res.status(400).json({ error: "请提供合法的标签 ID 列表" });
    }

    let updatedCount = 0;
    channels.forEach((c) => {
      if (channelIds.includes(c.id)) {
        const currentTags = c.tagIds || c.groupIds || [];
        if (mode === "append") {
          const merged = new Set([...currentTags, ...groupIds]);
          c.tagIds = Array.from(merged);
          c.groupIds = Array.from(merged);
        } else if (mode === "remove") {
          const filtered = currentTags.filter(gId => !groupIds.includes(gId));
          c.tagIds = filtered;
          c.groupIds = filtered;
        } else {
          // Replace mode
          c.tagIds = groupIds;
          c.groupIds = groupIds;
        }
        updatedCount++;
      }
    });

    if (updatedCount > 0) {
      saveData();
    }
    res.json({ success: true, count: updatedCount });
  });

  // Batch remove channel from a single group / tag
  app.post(["/api/channels/batch-remove-group", "/api/channels/batch-remove-tag"], (req, res) => {
    const { channelIds, groupId } = req.body;
    if (!Array.isArray(channelIds) || channelIds.length === 0) {
      return res.status(400).json({ error: "请提供目标频道 ID 列表" });
    }
    if (!groupId) {
      return res.status(400).json({ error: "请提供目标标签 ID" });
    }

    let updatedCount = 0;
    channels.forEach((c) => {
      if (channelIds.includes(c.id)) {
        const currentTags = c.tagIds || c.groupIds || [];
        const filtered = currentTags.filter(gId => gId !== groupId);
        if (filtered.length !== currentTags.length) {
          c.tagIds = filtered;
          c.groupIds = filtered;
          updatedCount++;
        }
      }
    });

    if (updatedCount > 0) {
      saveData();
    }
    res.json({ success: true, count: updatedCount });
  });

  // Source endpoints
  app.post("/api/channels/:channelId/sources", (req, res) => {
    const { channelId } = req.params;
    const { url } = req.body;

    if (!url) {
      return res.status(400).json({ error: "播放链接为必填项" });
    }

    const channel = channels.find((c) => c.id === channelId);
    if (!channel) {
      return res.status(404).json({ error: "未找到频道" });
    }

    const newSource: LiveSource = {
      id: "src_" + Math.random().toString(36).substring(2, 10),
      url,
      
      
      status: "unknown" as "unknown",
    };

    channel.sources.push(newSource);
    saveData();
    res.status(201).json(newSource);
  });

  app.put("/api/channels/:channelId/sources/:sourceId", (req, res) => {
    const { channelId, sourceId } = req.params;
    const { url, status } = req.body;

    const channel = channels.find((c) => c.id === channelId);
    if (!channel) {
      return res.status(404).json({ error: "未找到频道" });
    }

    const source = channel.sources.find((s) => s.id === sourceId);
    if (!source) {
      return res.status(404).json({ error: "未找到直播源" });
    }

    if (url) source.url = url;
    if (status) source.status = status;

    saveData();
    res.json(source);
  });

  app.delete("/api/channels/:channelId/sources/:sourceId", (req, res) => {
    const { channelId, sourceId } = req.params;
    const channel = channels.find((c) => c.id === channelId);
    if (!channel) {
      return res.status(404).json({ error: "未找到频道" });
    }

    const initialLength = channel.sources.length;
    channel.sources = channel.sources.filter((s) => s.id !== sourceId);

    if (channel.sources.length === initialLength) {
      return res.status(404).json({ error: "未找到直播源" });
    }

    saveData();
    res.json({ success: true, message: "直播源删除成功" });
  });

  // Batch delete live sources of a channel
  app.post("/api/channels/:channelId/sources/batch-delete", (req, res) => {
    const { channelId } = req.params;
    const { sourceIds } = req.body;
    if (!Array.isArray(sourceIds) || sourceIds.length === 0) {
      return res.status(400).json({ error: "请提供要删除的直播线路 ID 列表" });
    }

    const channel = channels.find((c) => c.id === channelId);
    if (!channel) {
      return res.status(404).json({ error: "未找到频道" });
    }

    const initialCount = channel.sources.length;
    channel.sources = channel.sources.filter((s) => !sourceIds.includes(s.id));
    const deletedCount = initialCount - channel.sources.length;

    saveData();
    res.json({ success: true, count: deletedCount });
  });

  // Batch update live sources ISP and Province
  app.post("/api/channels/:channelId/sources/batch-update", (req, res) => {
    const { channelId } = req.params;
    const { sourceIds } = req.body;
    if (!Array.isArray(sourceIds) || sourceIds.length === 0) {
      return res.status(400).json({ error: "请提供要操作的直播线路 ID 列表" });
    }

    const channel = channels.find((c) => c.id === channelId);
    if (!channel) {
      return res.status(404).json({ error: "未找到频道" });
    }

    let updatedCount = 0;
    channel.sources.forEach((s) => {
      if (sourceIds.includes(s.id)) {
        updatedCount++;
      }
    });

    if (updatedCount > 0) {
      saveData();
    }
    res.json({ success: true, count: updatedCount });
  });

  // Global batch update live sources
  app.post("/api/sources/global-batch-update", (req, res) => {
    const { sourceIds, status } = req.body;
    if (!Array.isArray(sourceIds) || sourceIds.length === 0) {
      return res.status(400).json({ error: "请提供要操作的直播线路 ID 列表" });
    }

    let updatedCount = 0;
    channels.forEach((c) => {
      c.sources.forEach((s) => {
        if (sourceIds.includes(s.id)) {
          
          
          if (status !== undefined && status !== null && status !== "") s.status = status;
          updatedCount++;
        }
      });
    });

    if (updatedCount > 0) {
      saveData();
    }
    res.json({ success: true, count: updatedCount });
  });

  // Global batch delete live sources
  app.post("/api/sources/global-batch-delete", (req, res) => {
    const { sourceIds } = req.body;
    if (!Array.isArray(sourceIds) || sourceIds.length === 0) {
      return res.status(400).json({ error: "请提供要删除的直播线路 ID 列表" });
    }

    let deletedCount = 0;
    channels.forEach((c) => {
      const initialCount = c.sources.length;
      c.sources = c.sources.filter((s) => !sourceIds.includes(s.id));
      deletedCount += (initialCount - c.sources.length);
    });

    if (deletedCount > 0) {
      saveData();
    }
    res.json({ success: true, count: deletedCount });
  });

  // Bulk Upload File Handler Endpoint
  
  // Bulk Data Import (CSV/JSON)
  // Bulk Data Import (CSV/JSON)
  app.post("/api/import/bulk-data", (req, res) => {
    try {
      const { content, format, filename } = req.body;
      if (!content) return res.status(400).json({ error: "No content provided." });
      
      const isQingtingFile = Boolean(filename && String(filename).trim().toLowerCase().startsWith("qingtingfm"));
      const isRadioCnFile = Boolean(
        (filename && String(filename).trim().toLowerCase().startsWith("radio_cn_channels")) ||
        (filename && String(filename).trim().toLowerCase().includes("radio_cn"))
      );

      let parsedData = [];
      if (format === "json") {
        parsedData = JSON.parse(content);
      } else if (format === "csv") {
        parsedData = parseCSV(content, { columns: true, skip_empty_lines: true, trim: true, relax_quotes: true, relax_column_count: true });
      } else {
        return res.status(400).json({ error: "Unsupported format." });
      }

      if (!Array.isArray(parsedData)) {
        return res.status(400).json({ error: "Parsed data is not an array." });
      }

      let importedChannelsCount = 0;
      let updatedChannelsCount = 0;
      let importedSourcesCount = 0;

      const importTx = db.transaction((data) => {
        for (const item of data) {
          const name = item.name || item.名称 || item.channel || item.Title || item.电台名称 || item.频道名称 || item.广播名称 || item.channel_name || "未知频道";
          const qtfmIdFromItem = item.qingtingId || item.qingting_id || (!isRadioCnFile ? (item.电台ID || item.电台id || item.radioId || item.stationId) : "");
          const rcnIdFromItem = item.radioCnId || item.radio_cn_id || item.broadcast_id || item.channel_id || (isRadioCnFile ? (item.电台ID || item.频道ID || item.id) : "");
          const ximalayaIdFromItem = item.ximalayaId || item.ximalaya_id || item.喜马拉雅_ID || item.喜马拉雅ID || "";
          const cnrIdFromItem = item.cnrId || item.cnr_id || item.央广网_ID || item.央广网ID || "";
          
          const candidateUrls = extractStreamUrlsWithRegex(item, isQingtingFile, isRadioCnFile);
          let url = candidateUrls[0] || "";

          const categoryRaw = item.category || item.分类 || item.group || item.Group || item.所属分类 || "未分类";
          const logo = item.logo || item.图标 || item.Logo || item.封面图 || item.台标 || item.封面 || "";
          const epgId = item.epgId || generateDefaultEpgId(name);
          const description = item.description || item.描述 || item.电台描述 || item.简介 || "";
          const provinceRaw = item.province || item.省份 || item.所属省份 || "";
          const stdProv = standardizeProvince(provinceRaw);
          const province = stdProv || provinceRaw;
          const city = item.city || item.城市 || item.所属城市 || "";
          const frequency = item.frequency || item.频率 || item.调频 || "";
          const gain = item.gain || item.增益 || 1;
          
          if (candidateUrls.length === 0 && format === "csv" && !item.电台名称 && !item.name && !item.名称 && !item.channel && !item.Title && !item.频道名称) {
             continue;
          }

          // Process Categories
          const catNames = categoryRaw.split(/[,;，；、/|\\ ]+/).map((s: string) => s.trim()).filter(Boolean);
          if (catNames.length === 0) catNames.push("手动导入");

          const matchedGroupIds: string[] = [];
          for (const catName of catNames) {
            let existingGroup = tags.find((g) => g.name.toLowerCase() === catName.toLowerCase());
            if (!existingGroup) {
              if (!autoCreateChannel) continue;
              existingGroup = { id: "g_" + Math.random().toString(36).substring(2, 10), name: catName };
              tags.push(existingGroup);
              db.prepare("INSERT OR IGNORE INTO tags (id, name, type) VALUES (?, ?, ?)").run(existingGroup.id, existingGroup.name, "category");
            }
            if (existingGroup) matchedGroupIds.push(existingGroup.id);
          }

          // Auto-link standard province tag
          if (stdProv) {
            let provTag = tags.find(t => t.name === stdProv);
            if (!provTag) {
              provTag = { id: "g_" + Math.random().toString(36).substring(2, 10), name: stdProv };
              tags.push(provTag);
              try { db.prepare("INSERT OR IGNORE INTO tags (id, name, type) VALUES (?, ?, ?)").run(provTag.id, provTag.name, "province"); } catch (_) {}
            }
            if (provTag && !matchedGroupIds.includes(provTag.id)) {
              matchedGroupIds.push(provTag.id);
            }
          }

          const stdInfo = findAliasTemplate(name);
          const lookupName = stdInfo ? stdInfo.templateName : name;
          let channel = channels.find(
            (c) =>
              (rcnIdFromItem && c.radioCnId && c.radioCnId === rcnIdFromItem) ||
              (qtfmIdFromItem && c.qingtingId && c.qingtingId === qtfmIdFromItem) ||
              (ximalayaIdFromItem && c.ximalayaId && c.ximalayaId === ximalayaIdFromItem) ||
              (cnrIdFromItem && c.cnrId && c.cnrId === cnrIdFromItem) ||
              normalizeChannelName(c.name) === normalizeChannelName(lookupName) ||
              cleanChannelName(c.name) === cleanChannelName(lookupName) ||
              c.alias.some((a) => normalizeChannelName(a) === normalizeChannelName(lookupName)) ||
              (stdInfo && stdInfo.aliases.some(a => normalizeChannelName(c.name) === normalizeChannelName(a) || c.alias.some(ca => normalizeChannelName(ca) === normalizeChannelName(a))))
          );

          const qingtingIdVal = (isQingtingFile || qtfmIdFromItem) ? String(qtfmIdFromItem || "").trim() : "";
          const radioCnIdVal = rcnIdFromItem ? String(rcnIdFromItem).trim() : "";
          const ximalayaIdVal = ximalayaIdFromItem ? String(ximalayaIdFromItem).trim() : "";
          const cnrIdVal = cnrIdFromItem ? String(cnrIdFromItem).trim() : "";

          if (!channel) {
            if (!autoCreateChannel) continue;
            const cleanName = stdInfo ? stdInfo.templateName : name;
            const cleanAliases = stdInfo ? Array.from(new Set([cleanName, name, ...stdInfo.aliases])) : [name];
            channel = {
              id: "ch_" + Math.random().toString(36).substring(2, 10),
              name: cleanName,
              logo: logo || "https://images.unsplash.com/photo-1598257006458-087169a1f08d?auto=format&fit=crop&w=48&h=48&q=80",
              tagIds: matchedGroupIds,
              groupIds: matchedGroupIds,
              alias: cleanAliases,
              epgId: epgId,
              qingtingId: qingtingIdVal,
              radioCnId: radioCnIdVal,
              ximalayaId: ximalayaIdVal,
              cnrId: cnrIdVal,
              description: description,
              province: province,
              city: city,
              category: categoryRaw,
              frequency: frequency,
              sources: [],
            };
            channels.push(channel);

            refreshChannelDerivedFields(channel);
            db.prepare(`INSERT INTO channels (id, name, logo, tagIds, alias, epgId, description, province, city, category, frequency, gain, qingtingId, radioCnId, ximalayaId, cnrId, platformCount, streamCount, allStreamUrls) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
              .run(channel.id, channel.name, channel.logo, JSON.stringify(channel.tagIds), JSON.stringify(channel.alias), channel.epgId, description, province, city, categoryRaw, frequency, gain, channel.qingtingId || "", channel.radioCnId || "", channel.ximalayaId || "", channel.cnrId || "", channel.platformCount || 0, channel.streamCount || 0, JSON.stringify(channel.allStreamUrls || []));
            
            importedChannelsCount++;
          } else {
            let updated = false;
            if (!channel.qingtingId && qingtingIdVal) {
              channel.qingtingId = qingtingIdVal;
              db.prepare("UPDATE channels SET qingtingId = ? WHERE id = ?").run(qingtingIdVal, channel.id);
              updated = true;
            }
            if (!channel.radioCnId && radioCnIdVal) {
              channel.radioCnId = radioCnIdVal;
              db.prepare("UPDATE channels SET radioCnId = ? WHERE id = ?").run(radioCnIdVal, channel.id);
              updated = true;
            }
            if (!channel.ximalayaId && ximalayaIdVal) {
              channel.ximalayaId = ximalayaIdVal;
              db.prepare("UPDATE channels SET ximalayaId = ? WHERE id = ?").run(ximalayaIdVal, channel.id);
              updated = true;
            }
            if (!channel.cnrId && cnrIdVal) {
              channel.cnrId = cnrIdVal;
              db.prepare("UPDATE channels SET cnrId = ? WHERE id = ?").run(cnrIdVal, channel.id);
              updated = true;
            }
            if (!channel.province && province) { channel.province = province; updated = true; }
            if (!channel.city && city) { channel.city = city; updated = true; }
            if (!channel.frequency && frequency) { channel.frequency = frequency; updated = true; }
            if (stdInfo) {
              stdInfo.aliases.forEach(a => {
                if (!channel!.alias.includes(a)) {
                  channel!.alias.push(a);
                  updated = true;
                }
              });
              db.prepare("UPDATE channels SET alias = ? WHERE id = ?").run(JSON.stringify(channel.alias), channel.id);
            }
            if (updated) updatedChannelsCount++;
          }

          // Add all regex-extracted sources
          for (const candUrl of candidateUrls) {
            if (candUrl && !channel.sources.some((s) => s.url === candUrl)) {
              const newSource = {
                id: "src_" + Math.random().toString(36).substring(2, 10),
                url: candUrl,
                province: stdProv || "",
                status: "unknown" as "unknown",
              };
              channel.sources.push(newSource);
              db.prepare(`INSERT INTO sources (id, channelId, url, status) VALUES (?, ?, ?, ?)`).run(newSource.id, channel.id, newSource.url, newSource.status);
              importedSourcesCount++;
            }
          }

          // 重算并持久化派生字段（平台数量 / 直播流数量 / 全部流地址）
          refreshChannelDerivedFields(channel);
          db.prepare("UPDATE channels SET platformCount = ?, streamCount = ?, allStreamUrls = ? WHERE id = ?")
            .run(channel.platformCount || 0, channel.streamCount || 0, JSON.stringify(channel.allStreamUrls || []), channel.id);
        }
      });

      importTx(parsedData);
      
      const successMsg = isRadioCnFile
        ? `成功从 Radio CN (${filename || 'radio_cn_channels'}) 导入：新增 ${importedChannelsCount} 个频道，更新 ${updatedChannelsCount} 个频道，导入 ${importedSourcesCount} 条播放源`
        : `成功导入 ${importedChannelsCount} 个新频道, ${updatedChannelsCount > 0 ? `更新 ${updatedChannelsCount} 个频道, ` : ''}${importedSourcesCount} 个新播放源`;

      res.json({
        success: true,
        channels: importedChannelsCount,
        updated: updatedChannelsCount,
        sources: importedSourcesCount,
        message: successMsg
      });
    } catch (err: any) {
      console.error("Bulk import error:", err);
      res.status(500).json({ error: err.message || "Failed to process import" });
    }
  });

  
  // Import from CSV or JSON (Full Data)
  // ==================== IMPORT PROGRESS TRACKING ====================
  interface ImportJobState {
    jobId: string;
    filename: string;
    phase: "parsing" | "importing" | "finalizing" | "done" | "error";
    total: number;
    processed: number;
    channels: number;
    sources: number;
    startedAt: number;
    updatedAt: number;
    done: boolean;
    error?: string;
    message?: string;
  }
  const importJobs = new Map<string, ImportJobState>();

  const pruneImportJobs = () => {
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (const [key, job] of importJobs) {
      if (job.updatedAt < cutoff) importJobs.delete(key);
    }
  };

  // 查询导入进度（前端轮询）
  app.get("/api/import/progress/:jobId", (req, res) => {
    const job = importJobs.get(req.params.jobId);
    if (!job) return res.json({ found: false });
    res.json({
      found: true,
      phase: job.phase,
      filename: job.filename,
      total: job.total,
      processed: job.processed,
      channels: job.channels,
      sources: job.sources,
      done: job.done,
      error: job.error || "",
      message: job.message || "",
      elapsedMs: Date.now() - job.startedAt
    });
  });

  app.post("/api/import/csv-json", async (req, res) => {
    const { content, format, filename, jobId } = req.body;
    if (!content) {
      return res.status(400).json({ error: "文件内容为空" });
    }

    try {
      let importedChannelsCount = 0;
      let updatedChannelsCount = 0;
      let importedSourcesCount = 0;

      // 进度上报（前端通过 jobId 轮询）
      const jobKey = typeof jobId === "string" && jobId ? jobId : "";
      if (jobKey) {
        pruneImportJobs();
        importJobs.set(jobKey, {
          jobId: jobKey,
          filename: filename || "未命名文件",
          phase: "parsing",
          total: 0,
          processed: 0,
          channels: 0,
          sources: 0,
          startedAt: Date.now(),
          updatedAt: Date.now(),
          done: false
        });
      }
      let processedRows = 0;
      const reportProgress = (patch: Partial<ImportJobState> = {}, force = false) => {
        if (!jobKey) return;
        const job = importJobs.get(jobKey);
        if (!job) return;
        Object.assign(job, patch);
        job.processed = processedRows;
        job.channels = importedChannelsCount;
        job.sources = importedSourcesCount;
        job.updatedAt = Date.now();
        if (!force) return;
      };
      const tickRow = () => {
        processedRows++;
        if (processedRows % 25 === 0) reportProgress();
      };
      const isQingtingFile = Boolean(filename && String(filename).trim().toLowerCase().startsWith("qingtingfm"));
      const isRadioCnFile = Boolean(
        (filename && String(filename).trim().toLowerCase().startsWith("radio_cn_channels")) ||
        (filename && String(filename).trim().toLowerCase().includes("radio_cn"))
      );

      const getChannelByName = (
        name: string,
        rcnId?: string,
        qId?: string,
        extraIds?: { ximalayaId?: string; cnrId?: string }
      ) => {
        if (rcnId) {
          const byRcn = channels.find(c => c.radioCnId && c.radioCnId === rcnId);
          if (byRcn) return byRcn;
        }
        if (qId) {
          const byQtfm = channels.find(c => c.qingtingId && c.qingtingId === qId);
          if (byQtfm) return byQtfm;
        }
        if (extraIds?.ximalayaId) {
          const byXimalaya = channels.find(c => c.ximalayaId && c.ximalayaId === extraIds.ximalayaId);
          if (byXimalaya) return byXimalaya;
        }
        if (extraIds?.cnrId) {
          const byCnr = channels.find(c => c.cnrId && c.cnrId === extraIds.cnrId);
          if (byCnr) return byCnr;
        }
        return (
          channelLookup.get(normalizeChannelName(name)) ||
          channelLookup.get(cleanChannelName(name)) ||
          undefined
        );
      };

      // 名称/别名索引：避免每行都做 O(频道数) 全表扫描（大文件导入的主要耗时点）
      const channelLookup = new Map<string, Channel>();
      const registerChannelLookup = (ch: Channel) => {
        channelLookup.set(normalizeChannelName(ch.name), ch);
        channelLookup.set(cleanChannelName(ch.name), ch);
        for (const a of ch.alias || []) {
          if (!a) continue;
          channelLookup.set(normalizeChannelName(a), ch);
          channelLookup.set(cleanChannelName(a), ch);
        }
      };
      for (const c of channels) registerChannelLookup(c);

      // 平台 ID → 频道 索引：用直播源 URL 解析出的平台 ID 反查电台
      const platformIdIndex = new Map<string, Channel>();
      const registerPlatformId = (ch: Channel) => {
        for (const field of ["qingtingId", "radioCnId", "ximalayaId", "cnrId"] as const) {
          const value = (ch as any)[field];
          if (value && String(value).trim()) {
            platformIdIndex.set(`${field}:${String(value).trim()}`, ch);
          }
        }
      };
      for (const c of channels) registerPlatformId(c);
      const findChannelByUrlPlatformIds = (candidates: Map<string, Set<string>>) => {
        for (const [platform, ids] of candidates) {
          for (const id of ids) {
            const hit = platformIdIndex.get(`${platform}:${id}`);
            if (hit) return { channel: hit, platform, id };
          }
        }
        return null;
      };
      // 新建频道时用 URL 解析结果补齐平台 ID
      const applyUrlPlatformIds = (ch: Channel, candidates: Map<string, Set<string>>) => {
        let changed = false;
        for (const [platform, ids] of candidates) {
          const field = platform as "qingtingId" | "radioCnId" | "ximalayaId" | "cnrId";
          const current = (ch as any)[field];
          if (current && String(current).trim()) continue;
          const first = ids.values().next().value;
          if (first) {
            (ch as any)[field] = first;
            changed = true;
          }
        }
        return changed;
      };

      // 直播源 URL → 频道 索引：同一 URL 全系统只保留一份，避免重复导入
      const sourceUrlIndex = new Map<string, Channel>();
      const registerSourceUrl = (ch: Channel) => {
        for (const src of (ch.sources || [])) {
          const u = src && typeof src.url === "string" ? src.url.trim() : "";
          if (u && !sourceUrlIndex.has(u)) sourceUrlIndex.set(u, ch);
        }
      };
      channels.forEach(registerSourceUrl);

      // 分批让步于事件循环，保证前端轮询能实时拿到进度
      const maybeYield = async () => {
        if (processedRows % 25 === 0) {
          await new Promise<void>((resolve) => setImmediate(resolve));
        }
      };

      await (async () => {
        if (format === "json") {
          const data = JSON.parse(content);
          if (!Array.isArray(data)) throw new Error("JSON 格式错误，必须为数组");

          reportProgress({ phase: "importing", total: data.length }, true);

          for (const item of data as any[]) {
            tickRow();
            await maybeYield();
            const name = item.name || item.title;
            if (!name) continue;
             
             const qtfmIdFromItem = item.qingtingId || item.qingting_id || item.电台ID || item.电台id || item.radioId || item.stationId;
             const rcnIdFromItem = item.radioCnId || item.radio_cn_id || item.broadcast_id || item.channel_id;
             const ximalayaIdFromItem = item.ximalayaId || item.ximalaya_id || item.喜马拉雅_ID || item.喜马拉雅ID;
             const cnrIdFromItem = item.cnrId || item.cnr_id || item.央广网_ID || item.央广网ID;

             // 先抽取直播源 URL，用于「URL 平台 ID 反查电台」的匹配
             const candidateUrls = Array.from(new Set([
               ...(Array.isArray(item.streams) ? item.streams : (typeof item.streams === 'string' && item.streams ? [item.streams] : [])),
               ...(Array.isArray(item.urls) ? item.urls : (typeof item.urls === 'string' && item.urls ? [item.urls] : [])),
               ...extractStreamUrlsWithRegex(item, false, isRadioCnFile)
             ])).filter(Boolean);
             const urlIdCandidates = extractPlatformIdCandidates(candidateUrls);

             let ch = getChannelByName(name, rcnIdFromItem, qtfmIdFromItem, {
               ximalayaId: ximalayaIdFromItem ? String(ximalayaIdFromItem).trim() : "",
               cnrId: cnrIdFromItem ? String(cnrIdFromItem).trim() : ""
             });
             if (!ch) {
               const urlHit = findChannelByUrlPlatformIds(urlIdCandidates);
               if (urlHit) {
                 ch = urlHit.channel;
                 if (!(ch as any)[urlHit.platform]) {
                   (ch as any)[urlHit.platform] = urlHit.id;
                 }
               }
             }
             if (!ch) {
                if (!autoCreateChannel) continue;
                ch = {
                   id: "ch_" + Math.random().toString(36).substring(2, 10),
                   name: name,
                   logo: item.logo || item.icon || item.cover || item.coverImg || "",
                   tagIds: [],
                   groupIds: [],
                   alias: [name],
                   epgId: item.epgId || "",
                   qingtingId: qtfmIdFromItem ? String(qtfmIdFromItem).trim() : "",
                   radioCnId: rcnIdFromItem ? String(rcnIdFromItem).trim() : "",
                   ximalayaId: ximalayaIdFromItem ? String(ximalayaIdFromItem).trim() : "",
                   cnrId: cnrIdFromItem ? String(cnrIdFromItem).trim() : "",
                   description: item.description || item.desc || "",
                   province: item.province || "",
                   city: item.city || "",
                   category: item.category || item.genre || "",
                   frequency: item.frequency || "",
                   gain: item.gain || 1,
                   sources: []
                };
                
                if (item.genres && Array.isArray(item.genres)) {
                    for(const g of item.genres) {
                        let tg = tags.find(t => t.name.toLowerCase() === g.toLowerCase());
                        if (!tg) {
                            if (!autoCreateChannel) continue;
                            tg = { id: "g_" + Math.random().toString(36).substring(2,10), name: g };
                            tags.push(tg);
                        }
                        if (tg) {
                          if (!ch.tagIds.includes(tg.id)) ch.tagIds.push(tg.id);
                          if (!ch.groupIds.includes(tg.id)) ch.groupIds.push(tg.id);
                        }
                    }
                }

                if (ch.category) {
                   const cats = ch.category.split(/[,，、/|\\ \t]+/).map((s: string) => s.trim()).filter(Boolean);
                   for (const catName of cats) {
                       let tg = tags.find(t => t.name.toLowerCase() === catName.toLowerCase());
                       if (!tg) {
                           if (!autoCreateChannel) continue;
                           tg = { id: "g_" + Math.random().toString(36).substring(2,10), name: catName };
                           tags.push(tg);
                       }
                       if (tg) {
                         if (!ch.tagIds.includes(tg.id)) ch.tagIds.push(tg.id);
                         if (!ch.groupIds.includes(tg.id)) ch.groupIds.push(tg.id);
                       }
                   }
                }

                applyUrlPlatformIds(ch, urlIdCandidates);
                channels.push(ch);
                registerChannelLookup(ch);
                registerPlatformId(ch);
                importedChannelsCount++;
             } else {
                let updated = false;
                if (!ch.logo && (item.logo || item.icon || item.cover)) { ch.logo = item.logo || item.icon || item.cover; updated = true; }
                if (!ch.description && item.description) { ch.description = item.description; updated = true; }
                if (!ch.province && item.province) { ch.province = item.province; updated = true; }
                if (!ch.city && item.city) { ch.city = item.city; updated = true; }
                if (qtfmIdFromItem && !ch.qingtingId) { ch.qingtingId = String(qtfmIdFromItem).trim(); updated = true; }
                if (rcnIdFromItem && !ch.radioCnId) { ch.radioCnId = String(rcnIdFromItem).trim(); updated = true; }
                if (ximalayaIdFromItem && !ch.ximalayaId) { ch.ximalayaId = String(ximalayaIdFromItem).trim(); updated = true; }
                if (cnrIdFromItem && !ch.cnrId) { ch.cnrId = String(cnrIdFromItem).trim(); updated = true; }
                if (applyUrlPlatformIds(ch, urlIdCandidates)) updated = true;
                // 命中已有电台（名称/别名/直播源平台 ID）时，把本次导入的名称并入别名，便于后续匹配
                if (name && !ch.alias.includes(name)) {
                  ch.alias.push(name);
                  updated = true;
                }
                registerPlatformId(ch);
                if (updated) updatedChannelsCount++;
             }

             for (const url of candidateUrls) {
               if (url && !ch.sources.some((s: any) => s.url === url)) {
                 const urlKey = String(url).trim();
                 const urlOwner = sourceUrlIndex.get(urlKey);
                 if (urlOwner && urlOwner.id !== ch.id) {
                   // 该直播源已归属其他电台：不重复导入，只把本次名称并入其别名
                   if (name && normalizeChannelName(name) !== normalizeChannelName(urlOwner.name) && !urlOwner.alias.includes(name)) {
                     urlOwner.alias.push(name);
                   }
                   continue;
                 }
                 ch.sources.push({
                   id: "src_" + Math.random().toString(36).substring(2, 10),
                   url: url,
                   status: "unknown" as "unknown"
                 });
                 if (!sourceUrlIndex.has(urlKey)) sourceUrlIndex.set(urlKey, ch);
                 importedSourcesCount++;
                 }
                 }
                 }
                 } else if (format === "csv") {
          const records = parseCSV(content, {
            columns: (header: string[]) => header.map(col => col.trim()),
            skip_empty_lines: true,
            relax_quotes: true,
            relax_column_count: true
          });
          
          reportProgress({ phase: "importing", total: records.length }, true);

          for (const row of records as any[]) {
            tickRow();
            await maybeYield();
            const name = (
              row['电台名称'] || row['频道名称'] || row['广播名称'] ||
              row['channel_name'] || row['channelName'] || row['radio_name'] ||
              row['name'] || row['title'] || row['名称'] || row['频道'] || row['电台名'] || ''
            ).trim();
            if (!name) continue;

             const radioCnIdFromRow = (
               row['radio_cn_id'] || row['radioCnId'] || row['broadcast_id'] || row['broadcastId'] ||
               row['channel_id'] || row['channelId'] || row['云听ID'] || row['云听_ID'] || row['广播ID'] ||
               (isRadioCnFile ? (row['电台ID'] || row['频道ID'] || row['id'] || row['ID']) : '') || ''
             ).trim();

             const qtfmIdFromRow = (
               row['qingtingId'] || row['qingting_id'] || row['蜻蜓FM_ID'] || row['蜻蜓FMID'] || row['蜻蜓ID'] ||
               (!isRadioCnFile ? (row['电台ID'] || row['电台id'] || row['电台Id'] || row['radioId'] || row['stationId']) : '') || ''
             ).trim();

             const ximalayaIdFromRow = (
               row['ximalayaId'] || row['ximalaya_id'] || row['喜马拉雅_ID'] || row['喜马拉雅ID'] || row['喜马拉雅'] || ''
             ).trim();

             const cnrIdFromRow = (
               row['cnrId'] || row['cnr_id'] || row['央广网_ID'] || row['央广网ID'] || row['央广网'] || ''
             ).trim();



             const aliasFromRow = (
               row['别名'] || row['alias'] || row['aliases'] || ''
             ).trim();


             const logo = (
               row['台标'] || row['封面图'] || row['图标'] || row['封面'] ||
               row['logo'] || row['Logo'] || row['icon'] || row['Icon'] ||
               row['cover'] || row['Cover'] || row['cover_url'] || row['coverUrl'] || ''
             ).trim();

             const rawProv = (
               row['所属省份'] || row['省份'] || row['省'] || row['地区'] ||
               row['province'] || row['Province'] || row['province_name'] || row['region'] || ''
             ).trim();
             const stdProv = standardizeProvince(rawProv);
             const province = stdProv || rawProv;

             const city = (
               row['所属城市'] || row['城市'] || row['市'] ||
               row['city'] || row['City'] || row['city_name'] || ''
             ).trim();

             const category = (
               row['所属分类'] || row['分类'] || row['类别'] || row['类型'] ||
               row['category'] || row['Category'] || row['genre'] || row['type'] || ''
             ).trim();

             const frequency = (
               row['频率'] || row['调频'] || row['中波'] ||
               row['frequency'] || row['Frequency'] || row['freq'] || ''
             ).trim();

             const description = (
               row['电台描述'] || row['频道描述'] || row['描述'] || row['简介'] ||
               row['description'] || row['Description'] || row['desc'] || ''
             ).trim();

             const epgId = (
               row['epgId'] || row['epg_id'] || row['EPG'] || row['epg'] || row['节目单ID'] || ''
             ).trim();

             const aliasIds = {
               ximalayaId: ximalayaIdFromRow,
               cnrId: cnrIdFromRow
             };

             // 先抽取本行直播源，用于「URL 平台 ID 反查电台」的匹配
             const candidateUrls = extractStreamUrlsWithRegex(row, isQingtingFile, isRadioCnFile);
             const urlIdCandidates = extractPlatformIdCandidates(candidateUrls);

             let ch = getChannelByName(name, radioCnIdFromRow, qtfmIdFromRow, aliasIds);
             if (!ch) {
               const urlHit = findChannelByUrlPlatformIds(urlIdCandidates);
               if (urlHit) {
                 ch = urlHit.channel;
                 if (!(ch as any)[urlHit.platform]) {
                   (ch as any)[urlHit.platform] = urlHit.id;
                 }
               }
             }
             if (!ch) {
                if (!autoCreateChannel) continue;
                const rowAliases = aliasFromRow
                  ? aliasFromRow.split(/[,;，；、|]+/).map((s: string) => s.trim()).filter(Boolean)
                  : [];
                ch = {
                   id: "ch_" + Math.random().toString(36).substring(2, 10),
                   name: name,
                   logo: logo,
                   tagIds: [],
                   groupIds: [],
                   alias: Array.from(new Set([name, ...rowAliases])),
                   epgId: epgId || generateDefaultEpgId(name),
                   qingtingId: (isQingtingFile || qtfmIdFromRow) ? String(qtfmIdFromRow || "").trim() : "",
                   radioCnId: radioCnIdFromRow ? String(radioCnIdFromRow).trim() : "",
                   ximalayaId: ximalayaIdFromRow ? String(ximalayaIdFromRow).trim() : "",
                   cnrId: cnrIdFromRow ? String(cnrIdFromRow).trim() : "",
                   description: description,
                   province: province,
                   city: city,
                   category: category,
                   frequency: frequency,
                   gain: parseFloat(row['gain']) || 1,
                   sources: []
                };

                // Link category tags
                if (ch.category) {
                   const cats = ch.category.split(/[,，、/|\\ \t]+/).map((s: string) => s.trim()).filter(Boolean);
                   for (const catName of cats) {
                       let tg = tags.find(t => t.name.toLowerCase() === catName.toLowerCase());
                       if (!tg) {
                           if (!autoCreateChannel) continue;
                           tg = { id: "g_" + Math.random().toString(36).substring(2,10), name: catName };
                           tags.push(tg);
                       }
                       if (tg) {
                         if (!ch.tagIds.includes(tg.id)) ch.tagIds.push(tg.id);
                         if (!ch.groupIds.includes(tg.id)) ch.groupIds.push(tg.id);
                       }
                   }
                }

                // Auto-link standard province tag
                if (stdProv) {
                   let pTag = tags.find(t => t.name === stdProv);
                   if (!pTag) {
                     pTag = { id: "g_" + Math.random().toString(36).substring(2, 10), name: stdProv };
                     tags.push(pTag);
                     try { db.prepare("INSERT OR IGNORE INTO tags (id, name, type) VALUES (?, ?, ?)").run(pTag.id, pTag.name, "province"); } catch (_) {}
                   }
                   if (pTag && !ch.tagIds.includes(pTag.id)) {
                     ch.tagIds.push(pTag.id);
                     ch.groupIds?.push(pTag.id);
                   }
                }

                applyUrlPlatformIds(ch, urlIdCandidates);
                channels.push(ch);
                registerChannelLookup(ch);
                registerPlatformId(ch);
                importedChannelsCount++;
             } else {
                let updated = false;
                if (!ch.logo && logo) { ch.logo = logo; updated = true; }
                if (!ch.description && description) { ch.description = description; updated = true; }
                if (!ch.province && province) { ch.province = province; updated = true; }
                if (!ch.city && city) { ch.city = city; updated = true; }
                if (!ch.frequency && frequency) { ch.frequency = frequency; updated = true; }
                if (!ch.category && category) { ch.category = category; updated = true; }
                if (!ch.qingtingId && qtfmIdFromRow) { ch.qingtingId = String(qtfmIdFromRow).trim(); updated = true; }
                if (!ch.radioCnId && radioCnIdFromRow) { ch.radioCnId = String(radioCnIdFromRow).trim(); updated = true; }
                if (!ch.ximalayaId && ximalayaIdFromRow) { ch.ximalayaId = String(ximalayaIdFromRow).trim(); updated = true; }
                if (!ch.cnrId && cnrIdFromRow) { ch.cnrId = String(cnrIdFromRow).trim(); updated = true; }
                if (applyUrlPlatformIds(ch, urlIdCandidates)) updated = true;
                // 命中已有电台（名称/别名/直播源平台 ID）时，把本次导入的名称并入别名，便于后续匹配
                if (name && !ch.alias.includes(name)) {
                  ch.alias.push(name);
                  updated = true;
                }
                registerPlatformId(ch);
                if (aliasFromRow) {
                  const rowAliases = aliasFromRow.split(/[,;，；、|]+/).map((s: string) => s.trim()).filter(Boolean);
                  for (const a of rowAliases) {
                    if (!ch.alias.includes(a)) { ch.alias.push(a); updated = true; }
                  }
                }
                
                // Also ensure standard province tag is linked
                if (stdProv) {
                   let pTag = tags.find(t => t.name === stdProv);
                   if (!pTag) {
                     pTag = { id: "g_" + Math.random().toString(36).substring(2, 10), name: stdProv };
                     tags.push(pTag);
                     try { db.prepare("INSERT OR IGNORE INTO tags (id, name, type) VALUES (?, ?, ?)").run(pTag.id, pTag.name, "province"); } catch (_) {}
                   }
                   if (pTag && !ch.tagIds.includes(pTag.id)) {
                     ch.tagIds.push(pTag.id);
                     if (ch.groupIds && !ch.groupIds.includes(pTag.id)) ch.groupIds.push(pTag.id);
                     updated = true;
                   }
                }

                if (updated) updatedChannelsCount++;
             }

             // candidateUrls 已在上方（匹配阶段）解析，这里直接写入线路
             candidateUrls.forEach((u) => {
               if (!ch.sources.some((s: any) => s.url === u)) {
                 const urlKey = String(u).trim();
                 const urlOwner = sourceUrlIndex.get(urlKey);
                 if (urlOwner && urlOwner.id !== ch.id) {
                   // 该直播源已归属其他电台：不重复导入，只把本次名称并入其别名
                   if (name && normalizeChannelName(name) !== normalizeChannelName(urlOwner.name) && !urlOwner.alias.includes(name)) {
                     urlOwner.alias.push(name);
                   }
                   return;
                 }
                 ch.sources.push({
                   id: "src_" + Math.random().toString(36).substring(2, 10),
                   url: u,
                   province: stdProv || "",
                   status: "unknown" as "unknown"
                 });
                 if (!sourceUrlIndex.has(urlKey)) sourceUrlIndex.set(urlKey, ch);
                 importedSourcesCount++;
                 }
                 });
                 }
                 }
        
                 reportProgress({ phase: "finalizing" }, true);
        saveData();

      })();
      
      const successMsg = isRadioCnFile
        ? `成功从 Radio CN (${filename || 'radio_cn_channels'}) 导入：新增 ${importedChannelsCount} 个新频道，更新 ${updatedChannelsCount} 个已有频道，导入 ${importedSourcesCount} 个新播放源`
        : `成功导入 ${importedChannelsCount} 个新频道, ${updatedChannelsCount > 0 ? `更新 ${updatedChannelsCount} 个已有频道, ` : ''}${importedSourcesCount} 个新播放源`;

      reportProgress({ phase: "done", done: true, message: successMsg }, true);

      res.json({
        success: true,
        channels: importedChannelsCount,
        updated: updatedChannelsCount,
        sources: importedSourcesCount,
        message: successMsg
      });
    } catch (e: any) {
      console.error("Import error", e);
      const failedJobId = typeof jobId === "string" && jobId ? jobId : "";
      const failedJob = failedJobId ? importJobs.get(failedJobId) : null;
      if (failedJob) {
        Object.assign(failedJob, {
          phase: "error" as const,
          done: true,
          error: e.message || "导入失败",
          updatedAt: Date.now()
        });
      }
      res.status(500).json({ error: e.message || "导入失败" });
    }
  });

  app.post("/api/import/file", (req, res) => {
    const { content, type } = req.body;
    if (!content) {
      return res.status(400).json({ error: "文件内容不能为空" });
    }

    try {
      const isM3u = type === "m3u" || content.includes("#EXTM3U");
      let importedChannelsCount = 0;
      let importedSourcesCount = 0;

      // 平台 ID → 频道 索引：用直播源 URL 解析出的平台 ID 反查电台
      // （与 /api/import/csv-json 保持一致，支持蜻蜓 https://lhttp.qingting.fm/live/20500041/64k.mp3 这类纯 URL 识别）
      const platformIdIndex = new Map<string, Channel>();
      const registerPlatformId = (ch: Channel) => {
        for (const field of ["qingtingId", "radioCnId", "ximalayaId", "cnrId"] as const) {
          const value = (ch as any)[field];
          if (value && String(value).trim()) {
            platformIdIndex.set(`${field}:${String(value).trim()}`, ch);
          }
        }
      };
      channels.forEach(registerPlatformId);
      const findChannelByUrlPlatformIds = (candidates: Map<string, Set<string>>) => {
        for (const [platform, ids] of candidates) {
          for (const id of ids) {
            const hit = platformIdIndex.get(`${platform}:${id}`);
            if (hit) return { channel: hit, platform: platform as "qingtingId" | "radioCnId" | "ximalayaId" | "cnrId", id };
          }
        }
        return null;
      };
      // 已有的频道补齐平台 ID
      const applyUrlPlatformIds = (ch: Channel, candidates: Map<string, Set<string>>) => {
        let changed = false;
        for (const [platform, ids] of candidates) {
          const field = platform as "qingtingId" | "radioCnId" | "ximalayaId" | "cnrId";
          const current = (ch as any)[field];
          if (current && String(current).trim()) continue;
          const first = ids.values().next().value;
          if (first) {
            (ch as any)[field] = first;
            changed = true;
          }
        }
        return changed;
      };

      // 直播源 URL → 频道 索引：同一 URL 全系统只保留一份，避免重复导入
      const sourceUrlIndex = new Map<string, Channel>();
      const registerSourceUrl = (ch: Channel) => {
        for (const src of (ch.sources || [])) {
          const u = src && typeof src.url === "string" ? src.url.trim() : "";
          if (u && !sourceUrlIndex.has(u)) sourceUrlIndex.set(u, ch);
        }
      };
      channels.forEach(registerSourceUrl);

      if (isM3u) {
        const lines = content.split(/\r?\n/);
        let currentInfo: any = null;

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].trim();
          if (line.startsWith("#EXTINF:")) {
            const logoMatch = line.match(/tvg-logo="([^"]+)"/) || line.match(/logo="([^"]+)"/);
            const groupMatch = line.match(/group-title="([^"]+)"/);
            const epgMatch = line.match(/tvg-id="([^"]+)"/) || line.match(/epg-id="([^"]+)"/);
            
            const commaIndex = line.indexOf(",");
            let name = "未知频道";
            if (commaIndex !== -1) {
              name = line.substring(commaIndex + 1).trim();
            }
            name = stripBitrateAndResolution(name);

            currentInfo = {
              name,
              logo: logoMatch ? logoMatch[1] : "",
              category: groupMatch ? groupMatch[1] : "手动导入",
              alias: [name],
              epgId: epgMatch ? epgMatch[1] : generateDefaultEpgId(name),
            };
          } else if (line && !line.startsWith("#") && currentInfo) {
            const url = line;

            // 相同直播源不重复导入：该 URL 已被系统中电台收录时，只把本次名称并入其别名
            const urlKey = url.trim();
            const urlOwner = sourceUrlIndex.get(urlKey);
            if (urlOwner) {
              const importedName = currentInfo && currentInfo.name;
              if (importedName && normalizeChannelName(importedName) !== normalizeChannelName(urlOwner.name) && !urlOwner.alias.includes(importedName)) {
                urlOwner.alias.push(importedName);
              }
              currentInfo = null;
              continue;
            }
            

            // Resolve categories
            const catNames = currentInfo.category.split(/[,;，；、/|\\ ]+/).map((s: string) => s.trim()).filter(Boolean);
            if (catNames.length === 0) catNames.push("手动导入");

            const matchedGroupIds: string[] = [];
            for (const catName of catNames) {
              let existingGroup = tags.find((g) => g.name.toLowerCase() === catName.toLowerCase());
              if (!existingGroup) {
                if (!autoCreateChannel) continue;
                existingGroup = {
                  id: "g_" + Math.random().toString(36).substring(2, 10),
                  name: catName,
                };
                tags.push(existingGroup);
                try {
                  db.prepare("INSERT OR IGNORE INTO tags (id, name, type) VALUES (?, ?, ?)").run(existingGroup.id, existingGroup.name, "category");
                } catch (e) {}
              }
              if (existingGroup) matchedGroupIds.push(existingGroup.id);
            }

            const stdInfo = findAliasTemplate(currentInfo.name);
            const lookupName = stdInfo ? stdInfo.templateName : currentInfo.name;

            // 直播源 URL → 平台 ID 候选（如 https://lhttp.qingting.fm/live/20500041/64k.mp3 → 20500041）
            const urlIdCandidates = extractPlatformIdCandidates([url]);

            let channel = channels.find(
              (c) =>
                normalizeChannelName(c.name) === normalizeChannelName(lookupName) ||
                c.alias.some((a: string) => normalizeChannelName(a) === normalizeChannelName(lookupName)) ||
                (stdInfo && stdInfo.aliases.some(a => normalizeChannelName(c.name) === normalizeChannelName(a) || c.alias.some(ca => normalizeChannelName(ca) === normalizeChannelName(a))))
            );

            // 名称/别名匹配不上时，用 URL 里的平台 ID 反查已有电台
            if (!channel) {
              const urlHit = findChannelByUrlPlatformIds(urlIdCandidates);
              if (urlHit) {
                channel = urlHit.channel;
                if (!(channel as any)[urlHit.platform]) {
                  (channel as any)[urlHit.platform] = urlHit.id;
                }
              }
            }

            if (!channel) {
              if (!autoCreateChannel) {
                currentInfo = null;
                continue;
              }
              const cleanName = stdInfo ? stdInfo.templateName : currentInfo.name;
              const cleanAliases = stdInfo
                ? Array.from(new Set([cleanName, currentInfo.name, ...stdInfo.aliases]))
                : currentInfo.alias;

              channel = {
                id: "ch_" + Math.random().toString(36).substring(2, 10),
                name: cleanName,
                logo: currentInfo.logo || "https://images.unsplash.com/photo-1598257006458-087169a1f08d?auto=format&fit=crop&w=48&h=48&q=80",
                tagIds: matchedGroupIds,
                groupIds: matchedGroupIds,
                alias: cleanAliases,
                epgId: currentInfo.epgId,
                sources: [],
              };
              channels.push(channel);
              importedChannelsCount++;
            } else {
              
            if (stdInfo) {
              stdInfo.aliases.forEach(a => {
                if (!channel!.alias.includes(a)) {
                  channel!.alias.push(a);
                }
              });
            }
            if (typeof currentInfo !== "undefined" && currentInfo && currentInfo.logo && !isInvalidLogo(currentInfo.logo)) {
              if (isInvalidLogo(channel.logo)) {
                channel.logo = currentInfo.logo;
              }
            }

            }

            // 命中（或新建）后补写平台 ID / 别名，并登记索引供本批次后续行反查
            applyUrlPlatformIds(channel, urlIdCandidates);
            registerPlatformId(channel);
            sourceUrlIndex.set(urlKey, channel);
            // 名称与系统内电台不一致时，并入该电台别名
            if (currentInfo && currentInfo.name && normalizeChannelName(currentInfo.name) !== normalizeChannelName(channel.name) && !channel.alias.includes(currentInfo.name)) {
              channel.alias.push(currentInfo.name);
            }

            if (!channel.sources.some((s) => s.url === url)) {
              channel.sources.push({
                id: "src_" + Math.random().toString(36).substring(2, 10),
                url,
                                
                status: "unknown" as "unknown",
              });
              importedSourcesCount++;
            }
            currentInfo = null;
          }
        }
      } else {
        // Parse TVBox TXT
        const lines = content.split(/\r?\n/);
        let currentCategory = "手动导入";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;

          if (line.includes(",#genre")) {
            currentCategory = line.split(",")[0].trim();
          } else if (line.includes(",")) {
            const parts = line.split(",");
            const nameWithSpecs = parts[0].trim();
            const url = parts[1].trim();

            // 相同直播源不重复导入：该 URL 已被系统中电台收录时，只把本次名称并入其别名
            const urlKey = url.trim();
            const urlOwner = sourceUrlIndex.get(urlKey);
            if (urlOwner) {
              const importedName = nameWithSpecs.split("#")[0].trim();
              if (importedName && normalizeChannelName(importedName) !== normalizeChannelName(urlOwner.name) && !urlOwner.alias.includes(importedName)) {
                urlOwner.alias.push(importedName);
              }
              continue;
            }

            let name = nameWithSpecs.split("#")[0].trim();
            name = stripBitrateAndResolution(name);

            // Resolve categories
            const catNames = currentCategory.split(/[,;，；、/|\\ ]+/).map((s: string) => s.trim()).filter(Boolean);
            if (catNames.length === 0) catNames.push("手动导入");

            const matchedGroupIds: string[] = [];
            for (const catName of catNames) {
              let existingGroup = tags.find((g) => g.name.toLowerCase() === catName.toLowerCase());
              if (!existingGroup) {
                if (!autoCreateChannel) continue;
                existingGroup = {
                  id: "g_" + Math.random().toString(36).substring(2, 10),
                  name: catName,
                };
                tags.push(existingGroup);
                try {
                  db.prepare("INSERT OR IGNORE INTO tags (id, name, type) VALUES (?, ?, ?)").run(existingGroup.id, existingGroup.name, "category");
                } catch (e) {}
              }
              if (existingGroup) matchedGroupIds.push(existingGroup.id);
            }

            const stdInfo = findAliasTemplate(name);
            const lookupName = stdInfo ? stdInfo.templateName : name;

            // 直播源 URL → 平台 ID 候选（如 https://lhttp.qingting.fm/live/20500041/64k.mp3 → 20500041）
            const urlIdCandidates = extractPlatformIdCandidates([url]);

            let channel = channels.find(
              (c) =>
                normalizeChannelName(c.name) === normalizeChannelName(lookupName) ||
                c.alias.some((a: string) => normalizeChannelName(a) === normalizeChannelName(lookupName)) ||
                (stdInfo && stdInfo.aliases.some(a => normalizeChannelName(c.name) === normalizeChannelName(a) || c.alias.some(ca => normalizeChannelName(ca) === normalizeChannelName(a))))
            );

            // 名称/别名匹配不上时，用 URL 里的平台 ID 反查已有电台
            if (!channel) {
              const urlHit = findChannelByUrlPlatformIds(urlIdCandidates);
              if (urlHit) {
                channel = urlHit.channel;
                if (!(channel as any)[urlHit.platform]) {
                  (channel as any)[urlHit.platform] = urlHit.id;
                }
              }
            }

            if (!channel) {
              if (!autoCreateChannel) continue;
              const cleanName = stdInfo ? stdInfo.templateName : name;
              const cleanAliases = stdInfo
                ? Array.from(new Set([cleanName, name, ...stdInfo.aliases]))
                : [name];

              channel = {
                id: "ch_" + Math.random().toString(36).substring(2, 10),
                name: cleanName,
                logo: "https://images.unsplash.com/photo-1598257006458-087169a1f08d?auto=format&fit=crop&w=48&h=48&q=80",
                tagIds: matchedGroupIds,
                groupIds: matchedGroupIds,
                alias: cleanAliases,
                epgId: generateDefaultEpgId(cleanName),
                sources: [],
              };
              channels.push(channel);
              importedChannelsCount++;
            } else {
              
            if (stdInfo) {
              stdInfo.aliases.forEach(a => {
                if (!channel!.alias.includes(a)) {
                  channel!.alias.push(a);
                }
              });
            }
                      }

          // 命中（或新建）后补写平台 ID / 别名，并登记索引供本批次后续行反查
          applyUrlPlatformIds(channel, urlIdCandidates);
          registerPlatformId(channel);
          sourceUrlIndex.set(urlKey, channel);
          // 名称与系统内电台不一致时，并入该电台别名
          if (name && normalizeChannelName(name) !== normalizeChannelName(channel.name) && !channel.alias.includes(name)) {
            channel.alias.push(name);
          }

          const existingSrc = channel.sources.find((s) => s.url === url);
          if (!existingSrc) {
            channel.sources.push({
              id: "src_" + Math.random().toString(36).substring(2, 10),
                url,
                                
                status: "unknown" as "unknown",
              });
              importedSourcesCount++;
            }
          }
        }
      }

      saveData();
      res.json({
        success: true,
        message: `成功导入 ${importedChannelsCount} 个频道，${importedSourcesCount} 个直播播放源`,
      });
    } catch (err: any) {
      res.status(500).json({ error: `解析文件出错: ${err.message || err}` });
    }
  });

  // Auto-Sync Config endpoints
  app.get("/api/sync-configs", (req, res) => {
    res.json(syncConfigs);
  });

  // Export sync configurations as a downloadable JSON file
  app.get("/api/sync-configs/export", (req, res) => {
    try {
      res.setHeader("Content-Disposition", "attachment; filename=\"radio_sync_subscriptions.json\"");
      res.setHeader("Content-Type", "application/json");
      res.json(syncConfigs);
    } catch (err: any) {
      res.status(500).json({ error: `导出订阅失败: ${err.message || err}` });
    }
  });

  // Import sync configurations from JSON list
  app.post("/api/sync-configs/import", (req, res) => {
    try {
      const { configs, overwrite } = req.body;
      if (!Array.isArray(configs)) {
        return res.status(400).json({ error: "导入的备份格式不合法：期望一个 JSON 数组" });
      }

      const importedConfigs: SyncConfig[] = [];
      for (const item of configs) {
        if (!item.name || !item.url) {
          continue; // Skip invalid entries
        }
        importedConfigs.push({
          id: item.id && !overwrite ? item.id : "sc_" + Math.random().toString(36).substring(2, 10),
          name: String(item.name).trim(),
          url: String(item.url).trim(),
          type: item.type === "txt" ? "txt" : "m3u",
          autoSync: item.autoSync !== undefined ? !!item.autoSync : true,
          syncInterval: Number(item.syncInterval) || 12,
          status: item.status || "never",
          message: item.message || "",
          lastSynced: item.lastSynced,
          disabled: !!item.disabled,
          consecutiveFailures: Number(item.consecutiveFailures) || 0,
          contentHash: item.contentHash,
          
        });
      }

      if (overwrite) {
        syncConfigs = importedConfigs;
      } else {
        // Merge - avoid duplicate URLs
        for (const imported of importedConfigs) {
          const existingIdx = syncConfigs.findIndex(c => c.url === imported.url);
          if (existingIdx >= 0) {
            // Update existing
            syncConfigs[existingIdx] = {
              ...syncConfigs[existingIdx],
              name: imported.name,
              type: imported.type,
              autoSync: imported.autoSync,
              syncInterval: imported.syncInterval,
              
            };
          } else {
            syncConfigs.push(imported);
          }
        }
      }

      saveData();
      res.json({
        success: true,
        message: `成功导入 ${importedConfigs.length} 项同步订阅配置`,
        syncConfigs
      });
    } catch (err: any) {
      res.status(500).json({ error: `导入订阅失败: ${err.message || err}` });
    }
  });

  app.post("/api/sync-configs", (req, res) => {
    const { name, url, type, autoSync, syncInterval, description, category } = req.body;
    if (!name || !url) {
      return res.status(400).json({ error: "同步名称和URL为必填项" });
    }

    const newConfig: SyncConfig = {
      id: "sc_" + Math.random().toString(36).substring(2, 10),
      name,
      url,
      type: type || "m3u",
      autoSync: !!autoSync,
      syncInterval: Number(syncInterval) || 12,
      status: "never",
      description: description || "",
      category: category || "",
    };

    syncConfigs.push(newConfig);
    saveData();
    res.status(201).json(newConfig);
  });

  app.put("/api/sync-configs/:id", (req, res) => {
    const { id } = req.params;
    const { name, url, type, autoSync, syncInterval, disabled, description, category } = req.body;

    const config = syncConfigs.find((c) => c.id === id);
    if (!config) {
      return res.status(404).json({ error: "同步配置未找到" });
    }

    if (name) config.name = name;
    if (url && url !== config.url) {
      config.url = url;
      config.contentHash = undefined;
      config.disabled = false;
      config.consecutiveFailures = 0;
    } else if (url) {
      config.url = url;
    }
    if (type) config.type = type;
    if (description !== undefined) config.description = description;
    if (category !== undefined) config.category = category;
    
    if (autoSync !== undefined) {
      config.autoSync = autoSync;
      if (autoSync === true) {
        config.disabled = false;
        config.consecutiveFailures = 0;
      }
    }
    if (syncInterval !== undefined) config.syncInterval = Number(syncInterval);
    if (disabled !== undefined) {
      config.disabled = !!disabled;
      if (disabled === false) {
        config.consecutiveFailures = 0;
      }
    }

    saveData();
    res.json(config);
  });

  app.delete("/api/sync-configs/:id", (req, res) => {
    const { id } = req.params;
    const initialLength = syncConfigs.length;
    syncConfigs = syncConfigs.filter((c) => c.id !== id);

    if (syncConfigs.length === initialLength) {
      return res.status(404).json({ error: "同步配置未找到" });
    }

    saveData();
    res.json({ success: true, message: "同步配置删除成功" });
  });

  // GET Preset GitHub Radio Sync Configs
  app.get("/api/sync-configs/presets", (req, res) => {
    res.json(DEFAULT_SYNC_CONFIGS);
  });

  // POST Add Preset GitHub Radio Sync Configs
  app.post("/api/sync-configs/presets/add", async (req, res) => {
    const { sourceIds, autoTriggerSync } = req.body || {};
    const toAdd = DEFAULT_SYNC_CONFIGS.filter((preset) => {
      if (sourceIds && Array.isArray(sourceIds) && sourceIds.length > 0) {
        return sourceIds.includes(preset.id);
      }
      return true;
    });

    let addedCount = 0;
    const addedConfigs: SyncConfig[] = [];
    for (const item of toAdd) {
      const existing = syncConfigs.find(
        (sc) => sc.url === item.url || sc.id === item.id
      );
      if (!existing) {
        const fresh: SyncConfig = { ...item };
        syncConfigs.push(fresh);
        addedConfigs.push(fresh);
        addedCount++;
      }
    }

    if (addedCount > 0) {
      saveData();
    }

    // Trigger sync in background if requested
    if (autoTriggerSync && addedConfigs.length > 0) {
      setTimeout(async () => {
        for (const cfg of addedConfigs) {
          try {
            await performSync(cfg, true);
          } catch (e) {
            console.error(`[Preset Sync Error] Failed to sync ${cfg.name}:`, e);
          }
        }
        saveData();
      }, 100);
    }

    res.json({
      success: true,
      message: `成功添加 ${addedCount} 个 GitHub 推荐电台同步源`,
      addedCount,
      syncConfigs,
    });
  });

  // Batch Run All Active Sync Configs
  app.post("/api/sync-configs/run-all", async (req, res) => {
    const activeConfigs = syncConfigs.filter((c) => !c.disabled);
    if (activeConfigs.length === 0) {
      return res.json({ success: true, message: "没有发现任何未禁用的订阅源", syncConfigs });
    }

    let successCount = 0;
    let failCount = 0;

    // Execute in parallel
    const promises = activeConfigs.map(async (config) => {
      config.status = "never";
      config.message = "正在进行后台批量同步...";
      config.consecutiveFailures = 0;
      const success = await performSync(config, true);
      if (success) {
        successCount++;
      } else {
        failCount++;
      }
    });

    await Promise.all(promises);
    saveData();

    res.json({
      success: true,
      message: `批量订阅同步完成：成功 ${successCount} 个，失败 ${failCount} 个`,
      syncConfigs
    });
  });

  // Manually Run Sync
  app.post("/api/sync-configs/:id/run", async (req, res) => {
    const { id } = req.params;
    const config = syncConfigs.find((c) => c.id === id);
    if (!config) {
      return res.status(404).json({ error: "同步配置未找到" });
    }

    config.status = "never";
    config.message = "正在进行后台同步...";
    config.disabled = false;
    config.consecutiveFailures = 0;
    
    // Run sync asynchronously forcing update on manual trigger
    const success = await performSync(config, true);
    if (success) {
      res.json({ success: true, message: "同步完成", config });
    } else {
      res.status(500).json({ error: "同步失败", config });
    }
  });

  // Link validation & latency speed checking triggered by browser
  app.post("/api/sources/test", (req, res) => {
    const { sourceIds, channelIds, concurrency, status } = req.body;

    if (testStatus.status === "running") {
      return res.status(400).json({ error: "已有正在运行的批量测速任务" });
    }

    // Capture files to check
    let targetSources: { id: string; channelId: string; url: string }[] = [];

    channels.forEach((channel) => {
      if (channelIds && !channelIds.includes(channel.id)) return;
      channel.sources.forEach((source) => {
        // Apply filter constraints if specified
        if (sourceIds && !sourceIds.includes(source.id)) return;
        
        
        if (status && status !== "all" && source.status !== status) return;

        targetSources.push({
          id: source.id,
          channelId: channel.id,
          url: source.url,
        });
      });
    });

    if (targetSources.length === 0) {
      return res.status(400).json({ error: "未选择或未检索到符合过滤条件的直播源进行测试" });
    }

    // Run task asynchronously
    const targetConcurrency = Number(concurrency) || 8;
    runConcurrentTest(targetSources, targetConcurrency);

    res.json({
      success: true,
      message: "批量多线程测速任务启动成功",
      task: {
        total: targetSources.length,
        status: "running"
      }
    });
  });

  // Option 2: Endpoint for client-side/browser speed test report submission
  app.post("/api/sources/client-test-results", (req, res) => {
    const { results, clientProvince } = req.body;
    if (!Array.isArray(results) || results.length === 0) {
      return res.status(400).json({ error: "请提供有效的客户端代测结果报告数据" });
    }

    let updatedCount = 0;
    results.forEach((r: any) => {
      const { sourceId, channelId, status, latency } = r;
      if (!sourceId || !status) return;

      channels.forEach((c) => {
        if (channelId && c.id !== channelId) return;
        const src = c.sources.find((s) => s.id === sourceId);
        if (src) {
          src.status = status;
          if (latency !== undefined) {
            src.latency = latency;
          }
          src.lastChecked = new Date().toISOString();
          
          
          
          updatedCount++;
        }
      });
    });

    if (updatedCount > 0) {
      saveData();
    }
    res.json({ success: true, count: updatedCount });
  });

  app.get("/api/sources/test-status", (req, res) => {
    res.json(testStatus);
  });

  // Detect client IP information (ISP and Province)
  app.get("/api/sources/detect-ip", async (req, res) => {
    try {
      let clientIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "127.0.0.1";
      if (Array.isArray(clientIp)) {
        clientIp = clientIp[0];
      }
      if (typeof clientIp === "string" && clientIp.includes(",")) {
        clientIp = clientIp.split(",")[0].trim();
      }
      
      if (clientIp === "::1" || clientIp === "::ffff:127.0.0.1") {
        clientIp = "127.0.0.1";
      }

      let detectedIp = String(clientIp);
      res.json({ ip: detectedIp });
    } catch (err: any) {
      console.error("[IP Detect ERROR]:", err.message);
      res.json({ ip: "127.0.0.1" });
    }
  });

  // Stop running batch test
  app.post("/api/sources/test-cancel", (req, res) => {
    if (testStatus.status === "running") {
      testStatus.status = "idle";
      res.json({ success: true, message: "测试已中断" });
    } else {
      res.json({ success: true, message: "当前没有正在运行的测试任务" });
    }
  });

  // EPG Generator Timeline Helper
  // Yields Qingting FM or XMLTV or simulated EPG guide timelines
  app.get("/api/epg/guide", async (req, res) => {
    const { channelId, date } = req.query;
    const targetDate = date ? String(date) : new Date().toISOString().split("T")[0];

    const programsTemplate = [
      { time: "00:30", title: "深夜剧场：海外精选剧集" },
      { time: "06:00", title: "晨光早报：全球资讯连线" },
      { time: "07:30", title: "朝闻天下：今日头条聚焦" },
      { time: "09:00", title: "生活大百科：健康与膳食" },
      { time: "10:30", title: "纪录片：飞越神州大地" },
      { time: "12:00", title: "午间快报 / 新闻30分" },
      { time: "13:00", title: "午后星光影院 / 电台剧场" },
      { time: "15:30", title: "法治进行时：案例普法讲座" },
      { time: "17:00", title: "少儿卡通欢乐季：动画推荐" },
      { time: "18:00", title: "共同关注：社会热点探索" },
      { time: "19:00", title: "新闻联播 / 每日政经焦点" },
      { time: "19:30", title: "黄金档剧场：家和万事兴" },
      { time: "21:30", title: "今日关注 / 环球军事解析" },
      { time: "22:45", title: "晚间慢新闻 / 财经观察" },
      { time: "23:30", title: "体育集锦：巅峰竞技速览" },
    ];

    const getSchedulesForChannel = (chId: string, chName: string) => {
      const lowerName = (chName || "").toLowerCase();
      if (lowerName.includes("体育") || lowerName.includes("cctv5") || lowerName.includes("cctv-5")) {
        return [
          { time: "00:00", title: "体育赛事录像：欧冠1/4决赛" },
          { time: "06:00", title: "健身舞动：早晨活力拉伸" },
          { time: "08:00", title: "体育新闻：晨报速递" },
          { time: "09:30", title: "实况录像：美职篮常规赛精选" },
          { time: "12:00", title: "体坛快讯：午间直击" },
          { time: "13:30", title: "排球经典回眸：女排超级联赛" },
          { time: "15:00", title: "直播：全国游泳大奖赛决赛" },
          { time: "18:00", title: "体育新闻：体育世界" },
          { time: "19:30", title: "直播：中超联赛第15轮焦点大战" },
          { time: "22:00", title: "天下足球：足坛风云人物" },
          { time: "23:30", title: "武林大会：中国传统武术争霸" },
        ];
      }
      if (lowerName.includes("电影") || lowerName.includes("cctv6") || lowerName.includes("cctv-6")) {
        return [
          { time: "00:10", title: "译制经典：《肖申克的救赎》" },
          { time: "06:00", title: "华语动作精选：《一代宗师》" },
          { time: "08:15", title: "中国电影报道：大牌探班" },
          { time: "09:00", title: "温情家庭影院：《寻找朱莉》" },
          { time: "11:50", title: "译制片大汇聚：《盗梦空间》" },
          { time: "14:10", title: "古装史诗大片：《赤壁(上)》" },
          { time: "17:00", title: "科幻高能影院：《流浪地球》" },
          { time: "19:05", title: "中国电影报道：金鸡奖巡礼" },
          { time: "20:15", title: "首播影院：新片独家推荐" },
          { time: "22:30", title: "悬疑佳作：《看不见的客人》" },
        ];
      }
      if (lowerName.includes("新闻") || lowerName.includes("cctv13") || lowerName.includes("cctv-13")) {
        return [
          { time: "00:00", title: "新闻直播间：国际全解析" },
          { time: "06:00", title: "朝闻天下：晨间资讯首发" },
          { time: "09:00", title: "新闻直播间：国内整点聚焦" },
          { time: "12:00", title: "新闻30分：快报直达" },
          { time: "12:30", title: "每周质量报告：消费提示" },
          { time: "13:00", title: "新闻直播间：各地新闻资讯" },
          { time: "18:00", title: "共同关注：温暖民生故事" },
          { time: "19:00", title: "新闻联播：政经要闻" },
          { time: "19:35", title: "焦点访谈：深度舆论监督" },
          { time: "20:00", title: "东方时空：大国重器系列" },
          { time: "21:30", title: "新闻1+1：时事热点微评" },
          { time: "22:00", title: "国际时讯：环球视野" },
          { time: "23:00", title: "24小时：今日核心梳理" },
        ];
      }
      return programsTemplate;
    };

    const getEpgForChannelAndDate = async (ch: Channel): Promise<{ isSimulated: boolean; source: string; programs: any[]; qingtingId?: string }> => {
      // 1. Check Qingting FM EPG first
      const qId = ch.qingtingId || findQtfmStation(ch.name)?.id;
      if (qId) {
        // Try reading from SQLite cache first
        try {
          const cached = db.prepare("SELECT * FROM qtfm_epg_cache WHERE qingtingId = ?").get(qId) as any;
          if (cached && cached.programsJson) {
            const progs = JSON.parse(cached.programsJson);
            if (Array.isArray(progs) && progs.length > 0) {
              return { isSimulated: false, source: "蜻蜓FM 官方接口 (缓存)", programs: progs, qingtingId: qId };
            }
          }
        } catch (_) {}

        // Fetch live if cache miss
        const liveData = await fetchQingtingEpg(qId);
        if (liveData && liveData.programs && liveData.programs.length > 0) {
          const now = new Date().toISOString();
          try {
            db.prepare("INSERT OR REPLACE INTO qtfm_epg_cache (qingtingId, channelName, updatedAt, programsJson) VALUES (?, ?, ?, ?)").run(qId, liveData.channelName || ch.name, now, JSON.stringify(liveData.programs));
          } catch (_) {}
          return { isSimulated: false, source: "蜻蜓FM 官方接口 (实时)", programs: liveData.programs, qingtingId: qId };
        }
      }

      // 2. Check XMLTV EPG sources
      const activeEpgSrcs = epgSources.filter(s => s.active);
      for (const src of activeEpgSrcs) {
        const cache = getEpgCache(src.id);
        if (cache) {
          const entry = findMatchingEpgEntry(ch, cache);
          if (entry && entry.programs && entry.programs.length > 0) {
            const filtered = entry.programs.filter((p: any) => {
              const parsed = parseXmltvTime(p.start);
              return parsed.dateStr === targetDate;
            }).map((p: any) => {
              const parsed = parseXmltvTime(p.start);
              return {
                time: parsed.timeStr,
                title: p.title
              };
            });
            if (filtered.length > 0) {
              filtered.sort((a: any, b: any) => a.time.localeCompare(b.time));
              return { isSimulated: false, source: src.name, programs: filtered };
            }
          }
        }
      }

      // 3. Fallback simulated template
      return { isSimulated: true, source: "系统标准模版", programs: getSchedulesForChannel(ch.id, ch.name) };
    };

    if (channelId) {
      const channel = channels.find((c) => c.id === channelId);
      if (channel) {
        const epgRes = await getEpgForChannelAndDate(channel);
        return res.json({
          channelId,
          channelName: channel.name,
          qingtingId: epgRes.qingtingId || channel.qingtingId || "",
          date: targetDate,
          epgId: channel.epgId,
          isSimulated: epgRes.isSimulated,
          source: epgRes.source,
          programs: epgRes.programs,
        });
      }
    }

    // Yield mappings for all matched channels
    const guideMap = [];
    for (const c of channels) {
      const epgRes = await getEpgForChannelAndDate(c);
      guideMap.push({
        channelId: c.id,
        channelName: c.name,
        qingtingId: epgRes.qingtingId || c.qingtingId || "",
        epgId: c.epgId,
        source: epgRes.source,
        isSimulated: epgRes.isSimulated,
        programs: epgRes.programs,
      });
    }

    res.json({ date: targetDate, guides: guideMap });
  });

  // Manual Trigger Endpoint to Sync Qingting FM EPGs
  app.post("/api/epg/sync-qtfm", async (req, res) => {
    try {
      const result = await syncAllQingtingEpgs();
      res.json({
        success: true,
        message: `成功完成 ${result.successCount}/${result.totalCount} 个蜻蜓FM电台 EPG 节目单同步`,
        ...result
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "蜻蜓FM EPG 同步失败" });
    }
  });
  // Endpoint to match a channel name against Qingting FM station database
  app.get("/api/epg/match-qtfm", (req, res) => {
    try {
      const name = String(req.query.name || "").trim();
      if (!name) return res.status(400).json({ error: "提供名称为空" });
      const qtfmMatch = findQtfmStation(name);
      if (qtfmMatch) {
        return res.json({
          success: true,
          qtfm: {
            id: qtfmMatch.id,
            name: qtfmMatch.name,
            category: qtfmMatch.category,
            logo: qtfmMatch.logo,
            province: qtfmMatch.province,
            city: qtfmMatch.city,
            description: qtfmMatch.description
          }
        });
      }
      return res.json({ success: false, message: "未匹配到蜻蜓FM电台" });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "匹配失败" });
    }
  });

  // Endpoint to import default radio baseline channels from qtfm.csv
  app.post("/api/channels/import-qtfm", (req, res) => {
    try {
      if (qtfmStations.length === 0) {
        return res.status(400).json({ error: "内置蜻蜓FM数据文件 (qtfm.csv) 未就绪" });
      }

      let addedCount = 0;
      let updatedCount = 0;

      for (const st of qtfmStations) {
        let existing = channels.find(c => c.qingtingId === st.id || c.name === st.name || cleanChannelName(c.name) === cleanChannelName(st.name));
        
        const catTagIds = resolveCategoryTagIds(st.category || "电台");

        if (existing) {
          let changed = false;
          if (!existing.qingtingId) { existing.qingtingId = st.id; changed = true; }
          if (!existing.description && st.description) { existing.description = st.description; changed = true; }
          if (!existing.logo && st.logo) { existing.logo = st.logo; changed = true; }
          if (!existing.province && st.province) { existing.province = st.province; changed = true; }
          if (!existing.city && st.city) { existing.city = st.city; changed = true; }
          if (changed) updatedCount++;
        } else {
          const newCh: Channel = {
            id: `ch_qtfm_${st.id}`,
            name: cleanChannelName(st.name),
            tagIds: catTagIds,
            groupIds: catTagIds,
            logo: st.logo || "",
            alias: [cleanChannelName(st.name)],
            epgId: generateDefaultEpgId(st.name),
            description: st.description || "",
            province: st.province || "",
            city: st.city || "",
            category: st.category || "电台",
            qingtingId: st.id,
            sources: []
          };
          channels.push(newCh);
          addedCount++;
        }
      }

      saveData();
      res.json({
        success: true,
        message: `成功导入/同步蜻蜓FM基础电台数据：新增 ${addedCount} 个电台，关联/更新 ${updatedCount} 个已有频道`,
        addedCount,
        updatedCount,
        totalChannels: channels.length
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "导入蜻蜓FM电台数据失败" });
    }
  });

  // Endpoint to import default radio baseline channels from radio_cn_channels.csv
  app.post("/api/channels/import-radio-cn", (req, res) => {
    try {
      if (radioCnStations.length === 0) {
        loadRadioCnStations();
        if (radioCnStations.length === 0) {
          return res.status(400).json({ error: "内置 Radio CN 数据文件 (radio_cn_channels.csv) 未就绪" });
        }
      }

      let addedCount = 0;
      let updatedCount = 0;
      let sourcesCount = 0;

      for (const st of radioCnStations) {
        let existing = channels.find(c =>
          (c.radioCnId && c.radioCnId === st.id) ||
          c.name === st.name ||
          cleanChannelName(c.name) === cleanChannelName(st.name) ||
          c.alias.some(a => cleanChannelName(a) === cleanChannelName(st.name))
        );

        const catTagIds = resolveCategoryTagIds(st.category || "电台");

        // Auto resolve standard province tag
        const stdProv = standardizeProvince(st.province);
        let provTagId: string | null = null;
        if (stdProv) {
          let provTag = tags.find(t => t.name === stdProv);
          if (!provTag) {
            provTag = { id: "g_" + Math.random().toString(36).substring(2, 10), name: stdProv };
            tags.push(provTag);
            try { db.prepare("INSERT OR IGNORE INTO tags (id, name, type) VALUES (?, ?, ?)").run(provTag.id, provTag.name, "province"); } catch (_) {}
          }
          provTagId = provTag.id;
        }

        const targetTagIds = Array.from(new Set([...catTagIds, ...(provTagId ? [provTagId] : [])]));

        if (existing) {
          let changed = false;
          if (!existing.radioCnId && st.id) { existing.radioCnId = st.id; changed = true; }
          if (!existing.description && st.description) { existing.description = st.description; changed = true; }
          if ((!existing.logo || isInvalidLogo(existing.logo)) && st.logo) { existing.logo = st.logo; changed = true; }
          if (!existing.province && (stdProv || st.province)) { existing.province = stdProv || st.province; changed = true; }
          if (!existing.city && st.city) { existing.city = st.city; changed = true; }
          if (!existing.frequency && st.frequency) { existing.frequency = st.frequency; changed = true; }
          if (!existing.category && st.category) { existing.category = st.category; changed = true; }

          // Merge tags
          targetTagIds.forEach(tId => {
            if (!existing!.tagIds?.includes(tId)) {
              existing!.tagIds = existing!.tagIds || [];
              existing!.tagIds.push(tId);
              if (existing!.groupIds && !existing!.groupIds.includes(tId)) existing!.groupIds.push(tId);
              changed = true;
            }
          });

          // Add stream source(s) from regex-extracted stream URLs
          const targetUrls = (st.streamUrls && st.streamUrls.length > 0) ? st.streamUrls : (st.streamUrl ? [st.streamUrl] : []);
          for (const u of targetUrls) {
            if (u && !existing.sources.some(s => s.url === u)) {
              existing.sources.push({
                id: "src_" + Math.random().toString(36).substring(2, 10),
                url: u,
                province: stdProv || "",
                status: "unknown" as "unknown"
              });
              sourcesCount++;
              changed = true;
            }
          }

          if (changed) updatedCount++;
        } else {
          const newCh: Channel = {
            id: `ch_rcn_${st.id || Math.random().toString(36).substring(2, 10)}`,
            name: cleanChannelName(st.name),
            tagIds: targetTagIds,
            groupIds: targetTagIds,
            logo: st.logo || "",
            alias: [cleanChannelName(st.name)],
            epgId: generateDefaultEpgId(st.name),
            description: st.description || "",
            province: stdProv || st.province || "",
            city: st.city || "",
            category: st.category || "电台",
            frequency: st.frequency || "",
            radioCnId: st.id,
            sources: []
          };
          const targetUrls = (st.streamUrls && st.streamUrls.length > 0) ? st.streamUrls : (st.streamUrl ? [st.streamUrl] : []);
          for (const u of targetUrls) {
            if (u && !newCh.sources.some(s => s.url === u)) {
              newCh.sources.push({
                id: "src_" + Math.random().toString(36).substring(2, 10),
                url: u,
                province: stdProv || "",
                status: "unknown" as "unknown"
              });
              sourcesCount++;
            }
          }
          channels.push(newCh);
          addedCount++;
        }
      }

      saveData();
      res.json({
        success: true,
        message: `成功导入/同步 Radio CN 电台列表：新增 ${addedCount} 个频道，更新 ${updatedCount} 个已有频道，导入 ${sourcesCount} 条高可用直播源`,
        addedCount,
        updatedCount,
        sourcesCount,
        totalChannels: channels.length
      });
    } catch (err: any) {
      console.error("[RadioCN Import Error]:", err);
      res.status(500).json({ error: err.message || "导入 Radio CN 数据失败" });
    }
  });

  // AI Smart Auto-Correction Recommendation Endpoint
  app.post("/api/epg/ai-recommend", async (req, res) => {
    try {
      const { channelId, channelName } = req.body;
      let targetName = "";
      if (channelId) {
        const found = channels.find(c => c.id === channelId);
        if (found) {
          targetName = found.name;
        }
      }
      if (!targetName && channelName) {
        targetName = String(channelName).trim();
      }

      if (!targetName) {
        return res.status(400).json({ error: "缺少频道名称或频道ID" });
      }

      // 1. Gather all candidates from active EPG sources
      const candidates: { epgId: string; displayNames: string[]; sourceName: string }[] = [];
      const seenIds = new Set<string>();

      const activeEpgSrcs = epgSources.filter(s => s.active);
      for (const src of activeEpgSrcs) {
        const cache = getEpgCache(src.id);
        if (cache) {
          for (const [epgId, entry] of Object.entries(cache)) {
            const key = `${src.id}::${epgId}`;
            if (!seenIds.has(key)) {
              seenIds.add(key);
              candidates.push({
                epgId,
                displayNames: entry.displayNames || [],
                sourceName: src.name
              });
            }
          }
        }
      }

      // 2. Score and sort candidates to get the top 100
      const scoreCand = (name: string, cand: { epgId: string; displayNames: string[] }) => {
        const normTarget = name.toLowerCase().replace(/[\s\-hd高超清蓝光]/g, "");
        let maxScore = 0;

        const checkText = (text: string) => {
          const normText = text.toLowerCase().replace(/[\s\-hd高超清蓝光]/g, "");
          if (!normText || !normTarget) return 0;
          if (normText === normTarget) return 100;
          if (normTarget.includes(normText) || normText.includes(normTarget)) {
            return 50 + Math.min(normText.length, normTarget.length) * 5;
          }
          const s1 = new Set(normTarget.split(""));
          const s2 = new Set(normText.split(""));
          let intersection = 0;
          for (const char of s1) {
            if (s2.has(char)) intersection++;
          }
          if (intersection > 0) {
            return (intersection / Math.max(s1.size, s2.size)) * 40;
          }
          return 0;
        };

        maxScore = Math.max(maxScore, checkText(cand.epgId));
        if (cand.displayNames) {
          for (const display of cand.displayNames) {
            maxScore = Math.max(maxScore, checkText(display));
          }
        }
        return maxScore;
      };

      const scoredList = candidates
        .map(c => ({ candidate: c, score: scoreCand(targetName, c) }))
        .filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 100)
        .map(x => x.candidate);

      // 3. Get AI generate content

      const prompt = `你是一个智能Radio电台频道匹配专家。
我们正在为用户导入的频道：【${targetName}】匹配最合适的 EPG (电子节目单) ID。

下面是从当前已被激活的 EPG 节目源里筛选出的匹配候选列表（包含 epgId、displayNames、及来源Epg源名）：
${JSON.stringify(scoredList.map(c => ({ epgId: c.epgId, names: c.displayNames, src: c.sourceName })), null, 2)}

请根据：
1. 名字同义性（例如 CCTV-5 对应 CCTV5 或者 体育台，广东体育 对应 粤语体育）
2. 缩写和官方标准（例如 CCTV1 代表 Central China Television Channel 1，或者 湖南卫视 对应 Hunan-TV）
3. 剔除噪声（如 HD, 高清, 超清 等分辨率标识不影响频道属性）

请在候选项目中，选出最完美最精准的前 3 个推荐推荐。
如果候选列表没有完美匹配，请在 EPG 的标准命名规范下（如“cctv1”, “hunantv”等）推荐一个最合理的 EPG ID。并且说明这是非候选项目的常识性推荐。

请精确按照以下 JSON Schema 返回数据：
[
  {
    "epgId": "推荐匹配的 epgId",
    "displayName": "该 epgId 的代表名称 (例如 湖南卫视)",
    "reason": "推荐理由简短中文",
    "confidence": 0.95 // 匹配置信度，范围 0.0 到 1.0
  }
]`;

      const schema = {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            epgId: { type: Type.STRING },
            displayName: { type: Type.STRING },
            reason: { type: Type.STRING },
            confidence: { type: Type.NUMBER }
          },
          required: ["epgId", "displayName", "reason", "confidence"]
        }
      };

      const responseText = await generateAIContent(prompt, schema, "gemini-2.5-flash", "gpt-4o");
      if (!responseText) {
        throw new Error("模型未返回任何结果");
      }

      const results = JSON.parse(responseText.trim());
      res.json({ success: true, channelName: targetName, recommendations: results });
    } catch (err: any) {
      console.error("[EPG AI RECOMMEND ERROR]", err.message || err);
      res.status(500).json({ error: err.message || "智能匹配推荐失败，请检查 API Key 配置" });
    }
  });

  // CUSTOM EXPORTS/PLAYBACK API INTERFACE
  // Third-party players consume this!
  // Example usage: http://localhost:3000/api/export/m3u?status=active
  // Example usage: http://localhost:3000/api/export/txt?province=北京
  app.get("/api/export/m3u", async (req, res) => {
    const { category, status, limit } = req.query;
    
    // Default status filter to 'active' if not provided or empty. Pass 'all' for all sources.
    const targetStatus = (status !== undefined && String(status).trim() !== "") ? String(status) : "active";
    
    const playlistRows: string[] = ["#EXTM3U"];
    const maxLimit = limit ? parseInt(String(limit)) : 10;

    let filteredTags = tags;
    if (category) {
      filteredTags = tags.filter(t => t.name === String(category));
    }

    filteredTags.forEach((group) => {
      const groupName = group.name;
      const chs = channels.filter(c => {
        if (c.disabled) return false;
        const tIds = c.tagIds || c.groupIds || [];
        return tIds.includes(group.id);
      });
      
      chs.forEach((channel) => {
        let processedSources = getPlayableSources(channel.sources || []);
        
        let count = 0;
        processedSources.forEach((source) => {
          if (count >= maxLimit) return;
          if (targetStatus !== "all" && source.status !== targetStatus) return;
          
          const suffix = "";
          const channelDisplayName = `${channel.name}${suffix}`;
          
          playlistRows.push(`#EXTINF:-1 tvg-id="${channel.epgId || ''}" tvg-name="${channel.name}" tvg-logo="${channel.logo || ''}" group-title="${groupName}",${channelDisplayName}`);
          playlistRows.push(source.url);
          count++;
        });
      });
    });

    res.setHeader("Content-Type", "application/x-mpegurl");
    res.setHeader("Content-Disposition", "attachment; filename=\"radio_custom.m3u\"");
    res.send(playlistRows.join("\n"));
  });

  // TXT (TVBox compatible) format
  app.get("/api/export/txt", async (req, res) => {
    const { category, status, limit } = req.query;
    
    // Default status filter to 'active' if not provided or empty. Pass 'all' for all sources.
    const targetStatus = (status !== undefined && String(status).trim() !== "") ? String(status) : "active";

    const maxLimit = limit ? parseInt(String(limit)) : 10;
    const exportMap = new Map<string, string[]>();

    let filteredTags = tags;
    if (category) {
      filteredTags = tags.filter(t => t.name === String(category));
    }
    
    filteredTags.forEach((group) => {
      const groupName = group.name;
      const chs = channels.filter(c => {
        if (c.disabled) return false;
        const tIds = c.tagIds || c.groupIds || [];
        return tIds.includes(group.id);
      });
      
      chs.forEach((channel) => {
        let processedSources = getPlayableSources(channel.sources || []);
        
        let count = 0;
        processedSources.forEach((source) => {
          if (count >= maxLimit) return;
          if (targetStatus !== "all" && source.status !== targetStatus) return;
          
          const catName = groupName;
          if (!exportMap.has(catName)) {
            exportMap.set(catName, []);
          }
          const arr = exportMap.get(catName)!;
          const suffix = "";
          const channelDisplayName = `${channel.name}${suffix}`;
          arr.push(`${channelDisplayName},${source.url}`);
          count++;
        });
      });
    });

    const lines: string[] = [];
    exportMap.forEach((channelLines, catName) => {
      if (channelLines.length > 0) {
        lines.push(`${catName},#genre#`);
        lines.push(...channelLines);
      }
    });

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Content-Disposition", "attachment; filename=\"radio_custom.txt\"");
    res.send(lines.join("\n"));
  });
// Dynamic EPG XML TV interface
  // Returns generic valid XMLTV layout for connected players matching epgIds

  app.get("/api/export/radio.json", (req, res) => {
    const radioData = channels.filter(ch => !ch.disabled).map(ch => {
      let streamUrl = "";
      if (ch.sources && ch.sources.length > 0) {
        const activeSource = ch.sources.find(s => s.status === 'active') || ch.sources[0];
        streamUrl = activeSource.url;
      }
      
      const channelTags = (ch.tagIds || ch.groupIds || []).map(id => {
        const t = tags.find(x => x.id === id);
        return t ? t.name : id;
      }).filter(name => name && name !== "g_other" && name !== "其它" && name !== "其它频道");
      
      return {
        id: ch.id,
        name: ch.name,
        description: ch.description || "",
        streamUrl: streamUrl,
        coverUrl: ch.logo || "",
        tags: channelTags,
        category: ch.category || "",
        gain: ch.gain !== undefined ? ch.gain : 1,
        frequency: ch.frequency || ""
      };
    });
    
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.json(radioData);
  });

  app.get("/api/export/epg.xml", (req, res) => {
    const xmlHeader = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE tv SYSTEM "xmltv.dtd">
<tv generator-info-name="Radio Channel Manager" generator-info-url="http://localhost:3000/">`;

    const activeChannels = channels.filter(c => !c.disabled);

    const channelTags = activeChannels.map((c) => {
      const epgIdEscaped = escapeXml(c.epgId || generateDefaultEpgId(c.name));
      return `  <channel id="${epgIdEscaped}">
    <display-name lang="zh">${escapeXml(c.name)}</display-name>
    <icon src="${escapeXml(c.logo)}" />
  </channel>`;
    }).join("\n");

    const programTemplates = [
      { start: "000000", stop: "060000", title: "深夜温情院线" },
      { start: "060000", stop: "090000", title: "早晨第一线新闻" },
      { start: "090000", stop: "120000", title: "经典文娱纪实节目" },
      { start: "120000", stop: "130000", title: "午间时势观察" },
      { start: "130000", stop: "180000", title: "午后黄金人气戏剧" },
      { start: "180000", stop: "190000", title: "傍晚热门民生探索" },
      { start: "190000", stop: "200000", title: "晚间新闻报道集锦" },
      { start: "200000", stop: "223000", title: "金牌晚间档品质剧场" },
      { start: "223000", stop: "235959", title: "深夜体育与军事视界" },
    ];

    const todayStr = new Date().toISOString().split("T")[0].replace(/-/g, "");
    const activeEpgSources = epgSources.filter(s => s.active);

    const programTags = activeChannels.map((c) => {
      const epgIdEscaped = escapeXml(c.epgId || generateDefaultEpgId(c.name));
      
      let matchedPrograms: any[] = [];
      let found = false;

      for (const source of activeEpgSources) {
        const cache = getEpgCache(source.id);
        if (cache) {
          const entry = findMatchingEpgEntry(c, cache);
          if (entry && entry.programs && entry.programs.length > 0) {
            matchedPrograms = entry.programs;
            found = true;
            break;
          }
        }
      }

      if (found && matchedPrograms.length > 0) {
        return matchedPrograms.map((prog: any) => {
          return `  <programme start="${escapeXml(prog.start)}" stop="${escapeXml(prog.stop)}" channel="${epgIdEscaped}">
    <title lang="zh">${escapeXml(prog.title)}</title>
    ${prog.desc ? `<desc lang="zh">${escapeXml(prog.desc)}</desc>` : ""}
  </programme>`;
        }).join("\n");
      } else {
        return programTemplates.map((p) => {
          return `  <programme start="${todayStr}${p.start} +0800" stop="${todayStr}${p.stop} +0800" channel="${epgIdEscaped}">
    <title lang="zh">${escapeXml(p.title)}</title>
    <desc lang="zh">由 Radio 电台服务自动同步 matching epg channel id [${epgIdEscaped}]。</desc>
  </programme>`;
        }).join("\n");
      }
    }).join("\n");

    const xmlFooter = `</tv>`;
    
    res.setHeader("Content-Type", "application/xml");
    res.send(`${xmlHeader}\n${channelTags}\n${programTags}\n${xmlFooter}`);
  });

  // Compressed XML.GZ EPG feed
  app.get("/api/export/epg.xml.gz", (req, res) => {
    const xmlHeader = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE tv SYSTEM "xmltv.dtd">
<tv generator-info-name="Radio Channel Manager" generator-info-url="http://localhost:3000/">`;

    const activeChannels = channels.filter(c => !c.disabled);

    const channelTags = activeChannels.map((c) => {
      const epgIdEscaped = escapeXml(c.epgId || generateDefaultEpgId(c.name));
      return `  <channel id="${epgIdEscaped}">
    <display-name lang="zh">${escapeXml(c.name)}</display-name>
    <icon src="${escapeXml(c.logo)}" />
  </channel>`;
    }).join("\n");

    const programTemplates = [
      { start: "000000", stop: "060000", title: "深夜温情院线" },
      { start: "060000", stop: "090000", title: "早晨第一线新闻" },
      { start: "090000", stop: "120000", title: "经典文娱纪实节目" },
      { start: "120000", stop: "130000", title: "午间时势观察" },
      { start: "130000", stop: "180000", title: "午后黄金人气戏剧" },
      { start: "180000", stop: "190000", title: "傍晚热门民生探索" },
      { start: "190000", stop: "200000", title: "晚间新闻报道集锦" },
      { start: "200000", stop: "223000", title: "金牌晚间档品质剧场" },
      { start: "223000", stop: "235959", title: "深夜体育与军事视界" },
    ];

    const todayStr = new Date().toISOString().split("T")[0].replace(/-/g, "");
    const activeEpgSources = epgSources.filter(s => s.active);

    const programTags = activeChannels.map((c) => {
      const epgIdEscaped = escapeXml(c.epgId || generateDefaultEpgId(c.name));
      
      let matchedPrograms: any[] = [];
      let found = false;

      for (const source of activeEpgSources) {
        const cache = getEpgCache(source.id);
        if (cache) {
          const entry = findMatchingEpgEntry(c, cache);
          if (entry && entry.programs && entry.programs.length > 0) {
            matchedPrograms = entry.programs;
            found = true;
            break;
          }
        }
      }

      if (found && matchedPrograms.length > 0) {
        return matchedPrograms.map((prog: any) => {
          return `  <programme start="${escapeXml(prog.start)}" stop="${escapeXml(prog.stop)}" channel="${epgIdEscaped}">
    <title lang="zh">${escapeXml(prog.title)}</title>
    ${prog.desc ? `<desc lang="zh">${escapeXml(prog.desc)}</desc>` : ""}
  </programme>`;
        }).join("\n");
      } else {
        return programTemplates.map((p) => {
          return `  <programme start="${todayStr}${p.start} +0800" stop="${todayStr}${p.stop} +0800" channel="${epgIdEscaped}">
    <title lang="zh">${escapeXml(p.title)}</title>
    <desc lang="zh">由 Radio 电台服务自动同步 matching epg channel id [${epgIdEscaped}]。</desc>
  </programme>`;
        }).join("\n");
      }
    }).join("\n");

    const xmlFooter = `</tv>`;
    const fullXml = `${xmlHeader}\n${channelTags}\n${programTags}\n${xmlFooter}`;

    try {
      const compressed = zlib.gzipSync(Buffer.from(fullXml, "utf-8"));
      res.setHeader("Content-Type", "application/gzip");
      res.setHeader("Content-Disposition", "attachment; filename=\"epg.xml.gz\"");
      res.end(compressed);
    } catch (err: any) {
      console.error("[EPG GZIP COMPRESSION ERROR]", err);
      res.status(500).send("Internal Server Error during compression");
    }
  });

  // Clean-up and optimization APIs
  app.post("/api/cleanup/inactive", (req, res) => {
    let affectedCount = 0;
    channels.forEach((channel) => {
      const initialLength = channel.sources.length;
      channel.sources = channel.sources.filter((s) => s.status !== "inactive");
      affectedCount += (initialLength - channel.sources.length);
    });

    saveData();
    res.json({ success: true, message: `成功清理 ${affectedCount} 个失效链接直播源` });
  });

  // DB Manual Backup & Restore APIs
  app.get("/api/backups", (req, res) => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        return res.json({ success: true, backups: [] });
      }
      const files = fs.readdirSync(DATA_DIR);
      const backupFiles = files
        .filter((f) => (f.startsWith("radio_data_backup_") || f.startsWith("radio_data_sqlite_backup_")) && 
                       (f.endsWith(".json") || f.endsWith(".json.gz") || f.endsWith(".gz") || f.endsWith(".db") || f.endsWith(".db.gz")))
        .sort()
        .reverse(); // Newest first
      
      const backups = backupFiles.map((filename) => {
        const filePath = path.join(DATA_DIR, filename);
        const stat = fs.statSync(filePath);
        let size = stat.size;
        let uncompressedSize = stat.size;
        let channelCount = 0;
        let groupCount = 0;
        let tag = "自动备份";
        let isManual = false;
        let isCompressed = filename.endsWith(".gz") || filename.endsWith(".json.gz") || filename.endsWith(".db.gz");
        let format = filename.endsWith(".db") || filename.endsWith(".db.gz") ? "sqlite" : (isCompressed ? "gzip" : "json");
        
        if (filename.includes("_manual_") || filename.includes("_manual")) {
          isManual = true;
          tag = "手动备份";
        } else if (filename.includes("_before_restore_")) {
          tag = "恢复前自动应急快照";
        } else if (filename.includes("_auto_")) {
          tag = "定时自动化备份";
        }
        
        try {
          if (format !== "sqlite") {
            const fileBuf = fs.readFileSync(filePath);
            let contentStr = "";
            if (fileBuf.length >= 2 && fileBuf[0] === 0x1f && fileBuf[1] === 0x8b) {
              isCompressed = true;
              format = "gzip";
              const decompressed = zlib.gunzipSync(fileBuf);
              uncompressedSize = decompressed.length;
              contentStr = decompressed.toString("utf-8");
            } else {
              contentStr = fileBuf.toString("utf-8");
              uncompressedSize = fileBuf.length;
            }
            
            const parsed = JSON.parse(contentStr);
            channelCount = parsed.channels ? parsed.channels.length : 0;
            groupCount = (parsed.groups || parsed.tags) ? (parsed.groups || parsed.tags).length : 0;
            if (parsed.backupMeta && parsed.backupMeta.tag) {
              tag = parsed.backupMeta.tag;
              if (parsed.backupMeta.type === "manual") isManual = true;
            }
          }
        } catch (e) {
          // Ignored if parsing failed or binary sqlite
        }

        const compressionRatio = isCompressed && uncompressedSize > 0 && uncompressedSize > size
          ? Math.round((1 - size / uncompressedSize) * 100)
          : 0;
        
        return {
          filename,
          createdAt: stat.mtime || stat.birthtime,
          size,
          uncompressedSize,
          isCompressed,
          compressionRatio,
          format,
          type: isManual ? "manual" : "auto",
          tag,
          channelCount,
          groupCount
        };
      });
      
      res.json({ success: true, backups });
    } catch (err: any) {
      res.status(500).json({ error: "获取备份列表失败: " + err.message });
    }
  });

  app.post("/api/backups", (req, res) => {
    try {
      const { tag, compress = true } = req.body;
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const timestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
      
      const safeTag = tag ? tag.replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, "").substring(0, 25) : "手动备份";
      const isGzip = compress !== false;
      const filename = `radio_data_backup_manual_${timestamp}${isGzip ? ".json.gz" : ".json"}`;
      const filePath = path.join(DATA_DIR, filename);
      
      const backupContent = {
        tags,
        groups: tags,
        channels,
        syncConfigs,
        epgSources,
        adminPassword,
        githubProxy,
        backupMeta: {
          tag: safeTag,
          createdAt: now.toISOString(),
          type: "manual",
          compressed: isGzip,
          version: "2.0"
        }
      };
      
      const jsonStr = JSON.stringify(backupContent, null, 2);
      const rawBuffer = Buffer.from(jsonStr, "utf-8");
      
      if (isGzip) {
        const compressedBuffer = zlib.gzipSync(rawBuffer, { level: 9 });
        fs.writeFileSync(filePath, compressedBuffer);
        const ratio = Math.round((1 - compressedBuffer.length / rawBuffer.length) * 100);
        cleanOldBackups();
        res.json({ 
          success: true, 
          message: `Gzip 压缩备份创建成功！体积缩减 ${ratio}%`, 
          filename, 
          tag: safeTag,
          isCompressed: true,
          originalSize: rawBuffer.length,
          compressedSize: compressedBuffer.length,
          compressionRatio: ratio
        });
      } else {
        fs.writeFileSync(filePath, jsonStr, "utf-8");
        cleanOldBackups();
        res.json({ 
          success: true, 
          message: "标准 JSON 备份已成功创建", 
          filename, 
          tag: safeTag,
          isCompressed: false,
          originalSize: rawBuffer.length,
          compressedSize: rawBuffer.length,
          compressionRatio: 0
        });
      }
    } catch (err: any) {
      res.status(500).json({ error: "创建备份失败: " + err.message });
    }
  });

  app.post("/api/backups/restore", (req, res) => {
    try {
      const { filename, content, isBase64 } = req.body;
      
      // Save current database as compressed safety prior backup to prevent accidental loss
      const autoBackupName = `radio_data_backup_before_restore_${Date.now()}.json.gz`;
      try {
        const priorBackupJson = {
          tags,
          groups: tags,
          channels,
          syncConfigs,
          epgSources,
          adminPassword,
          githubProxy,
          backupMeta: {
            tag: "恢复前自动应急快照",
            createdAt: new Date().toISOString(),
            type: "auto",
            compressed: true
          }
        };
        const priorBuf = Buffer.from(JSON.stringify(priorBackupJson, null, 2), "utf-8");
        const priorGz = zlib.gzipSync(priorBuf, { level: 9 });
        fs.writeFileSync(path.join(DATA_DIR, autoBackupName), priorGz);
      } catch (backupErr) {
        console.error("[Restore Backup] Failed to write safety prior backup:", backupErr);
      }

      if (content) {
        let parsed: any;
        try {
          if (isBase64 || content.startsWith("H4sI") || content.startsWith("data:application/")) {
            const rawBase64 = content.includes(",") ? content.split(",")[1] : content;
            const buf = Buffer.from(rawBase64, "base64");
            if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
              const decompressed = zlib.gunzipSync(buf);
              parsed = JSON.parse(decompressed.toString("utf-8"));
            } else {
              parsed = JSON.parse(buf.toString("utf-8"));
            }
          } else {
            parsed = JSON.parse(content);
          }
        } catch (e: any) {
          return res.status(400).json({ error: "备份文件解析失败，请确保格式为合法的 JSON 或 Gzip 压缩快照包: " + e.message });
        }

        if (!parsed.channels && !parsed.groups && !parsed.tags) {
          return res.status(400).json({ error: "备份文件格式不正确 (未检测到 channels、tags 或 groups 数据节点)" });
        }
        
        fs.writeFileSync(DATA_FILE, JSON.stringify(parsed, null, 2), "utf-8");
        loadData();
        return res.json({ 
          success: true, 
          message: `导入备份恢复成功！已恢复 ${parsed.channels?.length || 0} 个频道。原有数据已暂存为压缩应急快照：${autoBackupName}` 
        });
      }
      
      if (!filename) {
        return res.status(400).json({ error: "参数错误: filename 或者是 JSON/Gzip 备份内容 (content) 不能为空" });
      }
      
      const safeFilename = path.basename(filename);
      const filePath = path.join(DATA_DIR, safeFilename);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ error: "未找到指定的备份文件: " + safeFilename });
      }

      const fileBuf = fs.readFileSync(filePath);
      let jsonPayload = "";
      if ((fileBuf.length >= 2 && fileBuf[0] === 0x1f && fileBuf[1] === 0x8b) || safeFilename.endsWith(".gz")) {
        try {
          const decompressed = zlib.gunzipSync(fileBuf);
          jsonPayload = decompressed.toString("utf-8");
        } catch (gzErr: any) {
          return res.status(400).json({ error: "Gzip 备份解压缩失败: " + gzErr.message });
        }
      } else {
        jsonPayload = fileBuf.toString("utf-8");
      }

      const parsed = JSON.parse(jsonPayload);
      if (!parsed.channels && !parsed.groups && !parsed.tags) {
        return res.status(400).json({ error: "备份文件数据缺失关键节点" });
      }

      fs.writeFileSync(DATA_FILE, JSON.stringify(parsed, null, 2), "utf-8");
      loadData();
      res.json({ 
        success: true, 
        message: `成功恢复至备份 [${safeFilename}]，数据已实时刷新！先前版本已自动留存为应急快照：${autoBackupName}` 
      });
    } catch (err: any) {
      res.status(500).json({ error: "恢复备份失败: " + err.message });
    }
  });

  app.delete("/api/backups/:filename", (req, res) => {
    try {
      const filename = path.basename(req.params.filename);
      const filePath = path.join(DATA_DIR, filename);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ error: "未找到指定的备份文件" });
      }
      fs.unlinkSync(filePath);
      res.json({ success: true, message: "备份已成功删除" });
    } catch (err: any) {
      res.status(500).json({ error: "删除备份失败: " + err.message });
    }
  });

  // Direct Live Database Export (Gzip or JSON)
  app.get("/api/backups/export", (req, res) => {
    try {
      const compress = req.query.compress !== "false";
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const dateStr = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
      
      const payload = {
        tags,
        groups: tags,
        channels,
        syncConfigs,
        epgSources,
        adminPassword,
        githubProxy,
        backupMeta: {
          tag: "系统实时全量导出",
          createdAt: now.toISOString(),
          type: "export",
          compressed: compress,
          version: "2.0"
        }
      };

      const jsonStr = JSON.stringify(payload, null, 2);
      if (compress) {
        const rawBuf = Buffer.from(jsonStr, "utf-8");
        const gzBuf = zlib.gzipSync(rawBuf, { level: 9 });
        const downloadName = `radio_full_backup_${dateStr}.json.gz`;
        res.setHeader("Content-Type", "application/gzip");
        res.setHeader("Content-Disposition", `attachment; filename="${downloadName}"`);
        res.setHeader("Content-Length", gzBuf.length);
        res.end(gzBuf);
      } else {
        const downloadName = `radio_full_backup_${dateStr}.json`;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${downloadName}"`);
        res.send(jsonStr);
      }
    } catch (err: any) {
      res.status(500).json({ error: "导出全量备份失败: " + err.message });
    }
  });

  app.get("/api/backups/download/:filename", (req, res) => {
    try {
      const filename = path.basename(req.params.filename);
      const filePath = path.join(DATA_DIR, filename);
      if (!fs.existsSync(filePath)) {
        return res.status(404).send("File not found");
      }
      
      const uncompressRequested = req.query.uncompress === "true";
      const compressRequested = req.query.compress === "true";

      if (uncompressRequested && (filename.endsWith(".gz") || filename.endsWith(".json.gz"))) {
        const fileBuf = fs.readFileSync(filePath);
        const decompressed = zlib.gunzipSync(fileBuf);
        const outName = filename.replace(/\.gz$/, "");
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${outName}"`);
        return res.end(decompressed);
      }

      if (compressRequested && filename.endsWith(".json")) {
        const fileBuf = fs.readFileSync(filePath);
        const compressed = zlib.gzipSync(fileBuf, { level: 9 });
        const outName = `${filename}.gz`;
        res.setHeader("Content-Type", "application/gzip");
        res.setHeader("Content-Disposition", `attachment; filename="${outName}"`);
        return res.end(compressed);
      }

      if (filename.endsWith(".gz") || filename.endsWith(".json.gz")) {
        res.setHeader("Content-Type", "application/gzip");
      } else if (filename.endsWith(".json")) {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
      }
      res.download(filePath, filename);
    } catch (err: any) {
      res.status(500).send("下载备份文件发生错误: " + err.message);
    }
  });

  // Build Vite Middleware Setup
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        // 数据库/备份/日志文件不属于前端模块，写入时不能让 Vite 触发整页重载
        // （导入数据会频繁写 data/*.db，之前会把页面刷新掉并回到默认的「概览」页）
        watch: {
          ignored: [
            "**/data/**",
            "**/backups/**",
            "**/*.db",
            "**/*.db-wal",
            "**/*.db-shm",
            "**/*.log",
            "**/dist/**"
          ]
        }
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Serves static bundle in Production
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Bind to PORT 3000 and 0.0.0.0
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server loaded with ${channels.length} channels, running on http://localhost:${PORT}`);
  });
}

startServer();
