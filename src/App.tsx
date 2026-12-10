import React, { useState, useEffect, useMemo, useRef } from "react";
import { 
  Radio, 
  Activity, 
  Compass, 
  CheckCircle, 
  XCircle, 
  Plus, 
  Trash2, 
  Edit2, 
  RefreshCw, 
  Download, 
  Search, 
  Filter, 
  ExternalLink,
  Copy,
  Clock,
  Settings, Settings2,
  AlertCircle,
  UploadCloud,
  Upload,
  Check,
  Calendar,
  Layers,
  Zap,
  Play,
  FileText,
  Database,
  Shield,
  Info,
  Menu,
  X,
  Sliders,
  GitMerge,
  Sparkles,
  Globe,
  ChevronDown,
  ChevronUp,
  ArrowUpDown,
  Image as ImageIcon,
  Wand2,
  Tag as TagIcon,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Sun,
  Moon,
  Grid,
  Power,
  PowerOff,
  Ban,
  Archive,
  BookOpen,
  Tv,
  Music,
  MapPin
} from "lucide-react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Channel, LiveSource, SyncConfig, TestStatus, EpgGuide, Tag, EpgSource } from "./types";
import DashboardView from "./components/DashboardView";
import { PRESET_LOGOS, PRESET_CATEGORIES, searchPresetLogos, findBestPresetLogo, PresetLogoItem } from "./data/presetLogos";

export const ALL_STANDARD_PROVINCES = [
  "北京", "天津", "河北", "山西", "内蒙古",
  "辽宁", "吉林", "黑龙江",
  "上海", "江苏", "浙江", "安徽", "福建", "江西", "山东",
  "河南", "湖北", "湖南", "广东", "广西", "海南",
  "重庆", "四川", "贵州", "云南", "西藏",
  "陕西", "甘肃", "青海", "宁夏", "新疆",
  "香港", "澳门", "台湾"
];

export const GITHUB_RADIO_PRESETS = [
  {
    id: "sc-fanmingming",
    name: "Fanmingming 全国广播电台 (GitHub)",
    url: "https://raw.githubusercontent.com/fanmingming/live/main/radio/m3u/index.m3u",
    type: "m3u" as const,
    autoSync: true,
    syncInterval: 12,
    category: "全国综合 / 省市广播",
    description: "全国各省市综合广播、交通、音乐电台，自带官方高清台标与规范分类",
    badge: "热门首选",
    color: "emerald"
  },
  {
    id: "sc-yuechan",
    name: "YueChan 央视与地方精选频道 (GitHub)",
    url: "https://raw.githubusercontent.com/YueChan/Live/main/IPTV.m3u",
    type: "m3u" as const,
    autoSync: true,
    syncInterval: 12,
    category: "央广 / 核心频道",
    description: "精选央视频道、省市卫视及核心地方频道高可用线路",
    badge: "精选高可用",
    color: "blue"
  },
  {
    id: "sc-huangsuming",
    name: "HuangSuMing 总台与地方广播 (GitHub)",
    url: "https://raw.githubusercontent.com/huangsuming/iptv/main/list/radio.txt",
    type: "m3u" as const,
    autoSync: true,
    syncInterval: 12,
    category: "总台 / 地方广播",
    description: "中央人民广播电台总台频道与全国各主要省市地方广播电台汇编",
    badge: "省市地方台",
    color: "amber"
  },
  {
    id: "sc-kaigecai",
    name: "Kaige-Cai 流行音乐网络电台 (GitHub)",
    url: "https://raw.githubusercontent.com/kaige-cai/live/main/radio.m3u",
    type: "m3u" as const,
    autoSync: true,
    syncInterval: 12,
    category: "流行音乐 / 网络电台",
    description: "包含华语流行、亚洲流行、欧美潮流与经典音乐网络电台",
    badge: "音乐流行",
    color: "violet"
  },
  {
    id: "sc-1",
    name: "APTV 广播电台全集 (GitHub)",
    url: "https://raw.githubusercontent.com/Kimentanm/aptv/master/m3u/radio.m3u",
    type: "m3u" as const,
    autoSync: true,
    syncInterval: 12,
    category: "海量全集",
    description: "APTV 社区维护的海量国内外广播电台流媒体源集合",
    badge: "全量合集",
    color: "indigo"
  },
  {
    id: "sc-bbc-uk",
    name: "Free-TV 英国 BBC 广播精选 (GitHub)",
    url: "https://raw.githubusercontent.com/Free-TV/IPTV/master/playlists/playlist_uk.m3u8",
    type: "m3u" as const,
    autoSync: true,
    syncInterval: 24,
    category: "国际广播 / 经典",
    description: "BBC Radio 1/2/3/4/6 Music 等 320kbps 高音质国际广播",
    badge: "国际广播",
    color: "rose"
  }
];

export const DEFAULT_FALLBACK_LOGO_SVG = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none"><rect width="48" height="48" rx="12" fill="%23EEF2FF"/><path d="M24 14v20m-7-15a10 10 0 0 0 0 10m14-10a10 10 0 0 1 0 10m-20-15a16 16 0 0 0 0 20m26-20a16 16 0 0 1 0 20" stroke="%236366F1" stroke-width="2.5" stroke-linecap="round"/><circle cx="24" cy="24" r="3" fill="%234F46E5"/></svg>`;

export function getStationBadgeStyle(name: string) {
  const n = (name || "").toLowerCase();
  if (n.includes("cctv") || n.includes("央视")) {
    return { bg: "bg-rose-50 text-rose-600 border-rose-200", label: "CCTV" };
  }
  if (n.includes("卫视")) {
    return { bg: "bg-sky-50 text-sky-600 border-sky-200", label: "卫视" };
  }
  if (n.includes("音乐") || n.includes("music") || n.includes("947") || n.includes("101")) {
    return { bg: "bg-purple-50 text-purple-600 border-purple-200", label: "音乐" };
  }
  if (n.includes("交通") || n.includes("交广")) {
    return { bg: "bg-amber-50 text-amber-700 border-amber-200", label: "交通" };
  }
  if (n.includes("新闻") || n.includes("news") || n.includes("资讯")) {
    return { bg: "bg-blue-50 text-blue-600 border-blue-200", label: "新闻" };
  }
  if (n.includes("bbc") || n.includes("itv") || n.includes("sky") || n.includes("cnn") || n.includes("hbo")) {
    const word = n.match(/[a-z]{2,4}/i);
    return { bg: "bg-slate-800 text-white border-slate-700", label: word ? word[0].toUpperCase() : "TV" };
  }
  const clean = name.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, "").slice(0, 2);
  return { bg: "bg-indigo-50 text-indigo-600 border-indigo-200", label: clean || "电台" };
}

export const ChannelLogoBadge: React.FC<{
  logo?: string;
  name: string;
  className?: string;
  sizeClass?: string;
  disabled?: boolean;
}> = ({ logo, name, className = "", sizeClass = "w-8 h-8 rounded-lg", disabled = false }) => {
  const [hasError, setHasError] = useState(false);
  const badge = getStationBadgeStyle(name);

  useEffect(() => {
    setHasError(false);
  }, [logo]);

  if (!logo || logo.trim() === "" || hasError) {
    return (
      <div 
        className={`${sizeClass} flex flex-col items-center justify-center p-0.5 border font-black shadow-2xs select-none ${badge.bg} ${disabled ? "grayscale-50 opacity-75" : ""} ${className}`}
      >
        <span className="text-[10px] leading-none tracking-tighter truncate max-w-full px-0.5 font-sans font-bold">
          {badge.label}
        </span>
      </div>
    );
  }

  return (
    <img
      src={logo}
      alt={name}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      className={`${sizeClass} object-contain bg-slate-100 p-0.5 shadow-xs flex-shrink-0 transition-colors ${disabled ? "grayscale-50 opacity-80" : ""} ${className}`}
      onError={(e) => {
        e.currentTarget.onerror = null;
        setHasError(true);
      }}
    />
  );
};

/**
 * 独立的虚拟滚动电台列表。
 * 虚拟滚动会在每次滚动时为内部 state 更新，若与 App 主体同层会导致整个页面（8k+ 行 JSX）反复重渲染，
 * 这是列表滚动卡顿的主因。此处抽离为独立组件，滚动仅驱动列表本身重渲染。
 */
interface ChannelListProps {
  channels: Channel[];
  tags: Tag[];
  selectedChannelId?: string;
  selectedChannelIds: string[];
  resetToken: string;
  onSelectChannel: (ch: Channel) => void;
  onEditChannel: (ch: Channel) => void;
  onToggleDisabled: (ch: Channel) => void;
  onDeleteChannel: (id: string) => void;
  onToggleCheck: (id: string, checked: boolean) => void;
  onZoomLogo: (payload: { url: string; title: string; subtitle?: string }) => void;
}

const ChannelList: React.FC<ChannelListProps> = React.memo(({
  channels,
  tags,
  selectedChannelId,
  selectedChannelIds,
  resetToken,
  onSelectChannel,
  onEditChannel,
  onToggleDisabled,
  onDeleteChannel,
  onToggleCheck,
  onZoomLogo
}) => {
  const parentRef = useRef<HTMLDivElement>(null);

  // 标签名查表，避免每行多次 tags.find（O(n*m)）
  const tagNameMap = useMemo(() => {
    const map = new Map<string, string>();
    tags.forEach(t => map.set(t.id, t.name));
    return map;
  }, [tags]);

  const selectedIdSet = useMemo(() => new Set(selectedChannelIds), [selectedChannelIds]);

  const virtualizer = useVirtualizer({
    count: channels.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 94,
    overscan: 8
  });

  useEffect(() => {
    if (parentRef.current) {
      parentRef.current.scrollTop = 0;
    }
  }, [resetToken]);

  return (
    <div
      ref={parentRef}
      className="flex-1 overflow-y-auto min-h-[400px] overscroll-contain"
      id="channel_list_container"
    >
      {channels.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 text-slate-300">
          <Radio className="w-16 h-16 stroke-[1]" />
          <p className="text-xs font-medium mt-3">未检索到适配该条件的电台频道</p>
        </div>
      ) : (
        <div
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            width: "100%",
            position: "relative"
          }}
        >
          {virtualizer.getVirtualItems().map((virtualRow) => {
            const ch = channels[virtualRow.index];
            if (!ch) return null;
            const isSelected = selectedChannelId === ch.id;
            const isChecked = selectedIdSet.has(ch.id);
            const activeCount = (ch.sources || []).filter(s => s.status === "active").length;
            const tagNames = (ch.tagIds || ch.groupIds || [])
              .map(id => tagNameMap.get(id))
              .filter((n): n is string => Boolean(n));
            const platformDetail = [
              ch.qingtingId ? `蜻蜓 ${ch.qingtingId}` : "",
              ch.radioCnId ? `云听 ${ch.radioCnId}` : "",
              ch.ximalayaId ? `喜马 ${ch.ximalayaId}` : "",
              ch.cnrId ? `央广 ${ch.cnrId}` : ""
            ].filter(Boolean).join(" · ");
            return (
              <div
                key={ch.id}
                ref={virtualizer.measureElement}
                data-index={virtualRow.index}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  transform: `translateY(${virtualRow.start}px)`
                }}
                onClick={() => onSelectChannel(ch)}
                onDoubleClick={() => onEditChannel(ch)}
                className={`px-3.5 py-3 border-b border-slate-100 border-l-4 transition-colors flex items-center justify-between cursor-pointer ${
                  isSelected
                    ? "bg-blue-50/60 border-l-blue-600"
                    : ch.disabled
                      ? "bg-amber-50/25 hover:bg-amber-50/50 border-l-transparent"
                      : "hover:bg-slate-50 border-l-transparent"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <input
                    type="checkbox"
                    className="w-3.5 h-3.5 text-blue-600 border-slate-300 rounded focus:ring-blue-500 cursor-pointer flex-shrink-0"
                    checked={isChecked}
                    onClick={(e) => {
                      e.stopPropagation();
                    }}
                    onChange={(e) => {
                      onToggleCheck(ch.id, e.target.checked);
                    }}
                  />
                  <div
                    className="relative group/logo flex-shrink-0 cursor-zoom-in"
                    title="点击放大查看台标"
                    onClick={(e) => {
                      e.stopPropagation();
                      onZoomLogo({
                        url: ch.logo || DEFAULT_FALLBACK_LOGO_SVG,
                        title: ch.name,
                        subtitle: [ch.frequency, (ch.tagIds || ch.groupIds || []).map(gId => tagNameMap.get(gId)).filter(Boolean).join(", ")].filter(Boolean).join(" · ")
                      });
                    }}
                  >
                    <ChannelLogoBadge
                      logo={ch.logo}
                      name={ch.name}
                      sizeClass="w-8 h-8 rounded-lg"
                      disabled={ch.disabled}
                      className="group-hover/logo:ring-2 group-hover/logo:ring-blue-400"
                    />
                    <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover/logo:opacity-100 transition-opacity rounded-lg flex items-center justify-center pointer-events-none">
                      <ZoomIn className="w-3.5 h-3.5 text-white drop-shadow-xs" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    {/* 第一行：名称 + 状态 + 归属省市 */}
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`text-xs font-bold truncate ${ch.disabled ? "text-slate-500 line-through decoration-slate-300" : "text-slate-800"}`}
                        title={ch.name}
                      >
                        {ch.name}
                      </span>
                      {ch.disabled && (
                        <span className="text-[9px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 rounded shrink-0">已停播</span>
                      )}
                      {(ch.province || ch.city) && (
                        <span className="text-[9px] text-slate-400 font-normal shrink-0 truncate" title={`归属省市：${[ch.province, ch.city].filter(Boolean).join(" ")}`}>
                          {[ch.province, ch.city].filter(Boolean).join("·")}
                        </span>
                      )}
                    </div>

                    {/* 第二行：频率 · 分类 · 简介 */}
                    {(ch.frequency || ch.category || ch.description) && (
                      <p className="text-[10px] text-slate-500 font-normal truncate mt-0.5" title={ch.description || undefined}>
                        {[ch.frequency, ch.category].filter(Boolean).join(" · ")}
                        {ch.description ? (ch.frequency || ch.category ? " · " : "") + ch.description : ""}
                      </p>
                    )}

                    {/* 第三行：标签 + 平台（单行不换行，保证行高稳定；EPG ID 不在列表展示） */}
                    <div className="flex items-center gap-1 mt-1 min-w-0">
                      <div className="flex items-center gap-1 min-w-0 overflow-hidden whitespace-nowrap">
                        {tagNames.length > 0 ? (
                          <>
                            {tagNames.slice(0, 3).map((tName, i) => (
                              <span key={`${tName}-${i}`} className="text-[9px] text-slate-600 bg-slate-100 px-1.5 py-px rounded shrink-0">
                                {tName}
                              </span>
                            ))}
                            {tagNames.length > 3 && (
                              <span className="text-[9px] text-slate-400 shrink-0">+{tagNames.length - 3}</span>
                            )}
                          </>
                        ) : (
                          <span className="text-[9px] text-slate-300 shrink-0">未分类</span>
                        )}
                      </div>
                      {!!ch.platformCount && (
                        <span
                          className="shrink-0 text-[9px] text-slate-500 bg-slate-100 px-1.5 py-px rounded"
                          title={`已绑定平台：${platformDetail || "无"}`}
                        >
                          平台 {ch.platformCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                  {/* Count pill badge */}
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${ch.disabled ? "bg-amber-100/70 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
                    {activeCount} / {(ch.sources || []).length} <span className="hidden sm:inline">条有效</span>
                  </span>

                  {/* Small Quick Action Panel */}
                  <div className="flex gap-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleDisabled(ch);
                      }}
                      className={`p-1 rounded transition-colors cursor-pointer ${
                        ch.disabled
                          ? "text-amber-600 hover:bg-amber-100"
                          : "text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                      }`}
                      title={ch.disabled ? "当前为「已停播」，点击恢复播送（恢复导出）" : "当前为「正常播送」，点击标记为已停播（不再导出，仅留存记录）"}
                    >
                      {ch.disabled ? <PowerOff className="w-3.5 h-3.5" /> : <Power className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditChannel(ch);
                      }}
                      className="p-1 hover:bg-slate-100 text-slate-500 hover:text-slate-800 rounded transition-colors cursor-pointer"
                      title="编辑频道"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteChannel(ch.id);
                      }}
                      className="p-1 hover:bg-slate-100 text-red-500 hover:text-red-700 rounded transition-colors cursor-pointer"
                      title="删除频道"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});

export default function App() {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [syncConfigs, setSyncConfigs] = useState<SyncConfig[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [tagStats, setTagStats] = useState<any>(null);
  const [loadingStats, setLoadingStats] = useState(false);

  const fetchTagStats = async () => {
    setLoadingStats(true);
    try {
      const res = await fetch("/api/tags/stats");
      if (res.ok) {
        const data = await res.json();
        setTagStats(data);
      }
    } catch (e) {
      console.error("Fetch tag stats error:", e);
    } finally {
      setLoadingStats(false);
    }
  };
  const [githubProxy, setGithubProxy] = useState("");
  const [githubProxyInput, setGithubProxyInput] = useState("");
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [geminiApiKeyInput, setGeminiApiKeyInput] = useState("");
  
  const [aiProvider, setAiProvider] = useState("openrouter");
  const [openaiApiKey, setOpenaiApiKey] = useState("");
  const [openaiApiKeyInput, setOpenaiApiKeyInput] = useState("");
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState("");
  const [openaiBaseUrlInput, setOpenaiBaseUrlInput] = useState("");
  const [openaiModel, setOpenaiModel] = useState("");
  const [openaiModelInput, setOpenaiModelInput] = useState("");
  
  const [openrouterApiKey, setOpenrouterApiKey] = useState("");
  const [openrouterApiKeyInput, setOpenrouterApiKeyInput] = useState("");
  const [openrouterModel, setOpenrouterModel] = useState("google/gemini-2.5-flash:free");
  const [openrouterModelInput, setOpenrouterModelInput] = useState("google/gemini-2.5-flash:free");
  const [autoCreateChannel, setAutoCreateChannel] = useState(true);
  const [isBatchSyncing, setIsBatchSyncing] = useState(false);
  const [isSavingProxy, setIsSavingProxy] = useState(false);
  const [epgSources, setEpgSources] = useState<EpgSource[]>([]);
  const [isEpgLoading, setIsEpgLoading] = useState(false);
  const [epgForm, setEpgForm] = useState({ id: "", name: "", url: "", active: true });
  const [isEpgFormOpen, setIsEpgFormOpen] = useState(false);
  const [syncingEpgId, setSyncingEpgId] = useState<string | null>(null);
  const [isSyncingAllEpg, setIsSyncingAllEpg] = useState(false);
  const [isSyncingQtfmEpg, setIsSyncingQtfmEpg] = useState(false);
  const [isImportingQtfm, setIsImportingQtfm] = useState(false);
  const [isImportingRadioCn, setIsImportingRadioCn] = useState(false);
  const [testingStatus, setTestingStatus] = useState<TestStatus>({ status: "idle", total: 0, checked: 0, results: [] });
  const [activeTab, setActiveTab] = useState<string>("dashboard"); // dashboard, channels, sync, export, epg
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);

  // Cron Jobs State
  const [cronJobs, setCronJobs] = useState<any[]>([]);
  const [cronLogs, setCronLogs] = useState<any[]>([]);
  const [selectedCronJob, setSelectedCronJob] = useState<any>(null);

  const fetchCronJobs = async () => {
    try {
      const res = await fetch("/api/cron-jobs");
      const data = await res.json();
      if (data.success) {
        setCronJobs(data.jobs || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchCronLogs = async (jobId: string) => {
    try {
      const res = await fetch(`/api/cron-jobs/${jobId}/logs`);
      const data = await res.json();
      if (data.success) {
        setCronLogs(data.logs || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const updateCronJob = async (job: any) => {
    try {
      const res = await fetch(`/api/cron-jobs/${job.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(job),
      });
      if (res.ok) {
        showFeedback("success", "定时任务设置已保存并生效");
        fetchCronJobs();
      } else {
        showFeedback("error", "更新定时任务设置失败");
      }
    } catch (e) {
      console.error(e);
      showFeedback("error", "更新定时任务设置通信异常");
    }
  };

  const runCronJobManual = async (jobId: string) => {
    try {
      showFeedback("info", "已触发定时任务，正在后台启动...");
      const res = await fetch(`/api/cron-jobs/${jobId}/run`, { method: "POST" });
      const data = await res.json();
      if (res.ok && data.success) {
        showFeedback("success", data.message || "手动触发执行成功");
        fetchCronJobs();
        if (selectedCronJob?.id === jobId) fetchCronLogs(jobId);
      } else {
        showFeedback("error", data.error || "执行出错");
      }
    } catch (e) {
      console.error(e);
      showFeedback("error", "执行网络请求出错");
    }
  };

  useEffect(() => {
    if (activeTab === "cron") {
      fetchCronJobs();
    }
  }, [activeTab]);

  useEffect(() => {
    if (selectedCronJob) {
      fetchCronLogs(selectedCronJob.id);
    }
  }, [selectedCronJob]);

  const [channelSubTab, setChannelSubTab] = useState<"channels" | "tags" | "sources">("channels");
  
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedProvinceFilter, setSelectedProvinceFilter] = useState("all");
  const [channelStatusFilter, setChannelStatusFilter] = useState<"all" | "active" | "disabled">("all");
  const [selectedChannel, setSelectedChannel] = useState<Channel | null>(null);

  // States for Batch Province Tagging
  const [isBatchProvinceModalOpen, setIsBatchProvinceModalOpen] = useState(false);
  const [batchProvinceOverwrite, setBatchProvinceOverwrite] = useState(false);
  const [batchProvinceTarget, setBatchProvinceTarget] = useState<"selected" | "all">("selected");
  const [isBatchProvinceProcessing, setIsBatchProvinceProcessing] = useState(false);
  const [batchProvinceResult, setBatchProvinceResult] = useState<any>(null);

  // States for Tags Management Tab
  const [tagSearchKeyword, setTagSearchKeyword] = useState("");
  const [tagTypeFilter, setTagTypeFilter] = useState<"all" | "province" | "custom" | "empty">("all");
  const [isInitializingProvinces, setIsInitializingProvinces] = useState(false);
  const [isCleaningUnusedTags, setIsCleaningUnusedTags] = useState(false);

  // ChannelEditModal Tag Selection States (Search & Quick Create)
  const [channelModalTagSearch, setChannelModalTagSearch] = useState("");
  const [channelModalNewTagName, setChannelModalNewTagName] = useState("");
  const [isCreatingChannelModalTag, setIsCreatingChannelModalTag] = useState(false);

  // BatchTagModal Tag Selection States (Search & Quick Create)
  const [batchModalTagSearch, setBatchModalTagSearch] = useState("");
  const [batchModalNewTagName, setBatchModalNewTagName] = useState("");
  const [isCreatingBatchModalTag, setIsCreatingBatchModalTag] = useState(false);
  
  // Loading states
  const [loading, setLoading] = useState(true);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  // Form states for modals/editors
  const [isChannelModalOpen, setIsChannelModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<Channel | null>(null);
  const [channelForm, setChannelForm] = useState({
    name: "",
    groupIds: [] as string[],
    newGroupsString: "",
    logo: "",
    alias: "",
    epgId: "",
    description: "",
    province: "",
    city: "",
    category: "",
    frequency: "",
    gain: 1,
    disabled: false,
    qingtingId: "",
    radioCnId: "",
    ximalayaId: "",
    cnrId: ""
  });

  const [isSourceModalOpen, setIsSourceModalOpen] = useState(false);
  const [editingSource, setEditingSource] = useState<LiveSource | null>(null);
  const [sourceForm, setSourceForm] = useState({
    url: "",
    
      });

  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [editingSync, setEditingSync] = useState<SyncConfig | null>(null);
  const [syncForm, setSyncForm] = useState({
    name: "",
    url: "",
    type: "m3u" as "m3u" | "txt",
    autoSync: true,
    syncInterval: 12,
  });

  // States for Channel Merge with Base Channel Selection
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [mergeBaseChannelId, setMergeBaseChannelId] = useState<string>("");
  const [isMergingChannels, setIsMergingChannels] = useState(false);

  // States for subscription backups and import/export
  const [isImportSubscriptionsOpen, setIsImportSubscriptionsOpen] = useState(false);
  const [importSubscriptionsContent, setImportSubscriptionsContent] = useState("");
  const [importSubscriptionsMerge, setImportSubscriptionsMerge] = useState(true); // true = merge, false = overwrite
  const [isQuickBackupAvailable, setIsQuickBackupAvailable] = useState(!!localStorage.getItem("radio_sync_configs_backup"));

  // Progressive rendering / pagination states for large list optimizations to prevent browser out of memory (900MB+)
  const [channelPage, setChannelPage] = useState(1);
  const CHANNELS_PER_PAGE = 80;

  const [globalSourcePage, setGlobalSourcePage] = useState(1);
  const SOURCES_PER_PAGE = 200;

  // Manual Text Import paste box
  const [pasteContent, setPasteContent] = useState("");
  const [pasteType, setPasteType] = useState<"m3u" | "txt">("m3u");
  const [isImportingText, setIsImportingText] = useState(false);

  // API documentation tab state
  const [apiDocTab, setApiDocTab] = useState<"channels" | "sources">("channels");

  // EPG preview guide state
  const [epgGuide, setEpgGuide] = useState<EpgGuide | null>(null);
  const [epgLoading, setEpgLoading] = useState(false);

  // EPG Auto-Correction AI states
  const [aiRecommends, setAiRecommends] = useState<{ epgId: string; displayName: string; reason: string; confidence: number }[]>([]);
  const [aiRecommendLoading, setAiRecommendLoading] = useState(false);
  const [aiRecommendError, setAiRecommendError] = useState("");
  const [isAiEnriching, setIsAiEnriching] = useState(false);

  // Channel Sorting & AI Assistant States
  const [channelSortBy, setChannelSortBy] = useState<"default" | "name_asc" | "name_desc" | "sources_active_desc" | "sources_active_asc" | "sources_total_desc" | "sources_total_asc">("default");
  const [aiLogoCandidates, setAiLogoCandidates] = useState<Array<{ url: string; title: string; source: string }>>([]);
  const [isAiLogoSearching, setIsAiLogoSearching] = useState(false);
  const [aiCategorySuggestions, setAiCategorySuggestions] = useState<string[]>([]);
  const [isAiCategorySearching, setIsAiCategorySearching] = useState(false);
  const [isBatchAiModalOpen, setIsBatchAiModalOpen] = useState(false);
  const [batchAiLoading, setBatchAiLoading] = useState(false);

  // Enlarged Logo Lightbox Modal state
  const [enlargedLogo, setEnlargedLogo] = useState<{ url: string; title: string; subtitle?: string; dimensions?: { width: number; height: number } } | null>(null);
  const [logoZoomScale, setLogoZoomScale] = useState<number>(1);
  const [logoBgMode, setLogoBgMode] = useState<"checkered" | "dark" | "light">("checkered");

  // Preset Logo Knowledge Base Browser State
  const [isPresetLogoModalOpen, setIsPresetLogoModalOpen] = useState(false);
  const [presetLogoSearch, setPresetLogoSearch] = useState("");
  const [presetLogoCategory, setPresetLogoCategory] = useState<string>("all");

  const filteredPresetLogos = useMemo(() => {
    let list = PRESET_LOGOS;
    if (presetLogoCategory !== "all") {
      list = list.filter(p => p.category === presetLogoCategory);
    }
    if (presetLogoSearch.trim()) {
      return searchPresetLogos(presetLogoSearch, { 
        category: presetLogoCategory === "all" ? undefined : presetLogoCategory,
        limit: 100
      });
    }
    return list;
  }, [presetLogoCategory, presetLogoSearch]);

  const quickPresetMatch = useMemo(() => {
    if (!channelForm.name.trim()) return null;
    return findBestPresetLogo(channelForm.name);
  }, [channelForm.name]);

  // Reset zoom scale when opened
  const openEnlargedLogo = (logoData: { url: string; title: string; subtitle?: string }) => {
    if (!logoData.url || logoData.url.trim() === "") return;
    setEnlargedLogo(logoData);
    setLogoZoomScale(1);
    setLogoBgMode("checkered");
  };

  // Batch channel operations state
  const [selectedChannelIds, setSelectedChannelIds] = useState<string[]>([]);
  const [isBatchGroupModalOpen, setIsBatchGroupModalOpen] = useState(false);
  const [batchGroupForm, setBatchGroupForm] = useState<{ tagIds: string[]; mode: "replace" | "append" | "remove" }>({ tagIds: [], mode: "append" });

  // Batch live source operations state
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const [isBatchSourceModalOpen, setIsBatchSourceModalOpen] = useState(false);
  const [batchSourceForm, setBatchSourceForm] = useState({
        
  });

  // Global bulk source operations and filter states
  const [globalSourceSearch, setGlobalSourceSearch] = useState("");
      const [globalSourceStatus, setGlobalSourceStatus] = useState("all");
  const [selectedGlobalSourceIds, setSelectedGlobalSourceIds] = useState<string[]>([]);
  const [isBatchGlobalSourceModalOpen, setIsBatchGlobalSourceModalOpen] = useState(false);
  const [batchGlobalSourceForm, setBatchGlobalSourceForm] = useState({
        
    status: ""
  });

  // Auto-close enlarged logo on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && enlargedLogo) {
        setEnlargedLogo(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enlargedLogo]);

  // Auto-reset current pagination page limit back to 1 when search filters change
  useEffect(() => {
    setChannelPage(1);
  }, [searchQuery, selectedCategory]);

  useEffect(() => {
    setGlobalSourcePage(1);
  }, [globalSourceSearch, globalSourceStatus]);

  // Option 2 Client Local Speed Test engine and dynamic state
  const [isClientTesting, setIsClientTesting] = useState(false);
  const [clientTestProgress, setClientTestProgress] = useState(0);
  const [clientTestTotal, setClientTestTotal] = useState(0);
  const [clientTestResults, setClientTestResults] = useState<{ sourceId: string; channelId: string; url: string; status: "active" | "inactive"; latency: number }[]>([]);
      const [showApiDoc, setShowApiDoc] = useState(false);
  const [clientThreadCount, setClientThreadCount] = useState(4); // concurrent threads for client probe testing
  const [clientTestOnlyActive, setClientTestOnlyActive] = useState(false); // only test currently active sources
  const [isDetectingIp, setIsDetectingIp] = useState(false);
  const [detectedIp, setDetectedIp] = useState("");

  // Custom iframe-safe Confirmation Modal state
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const triggerConfirm = (title: string, message: string, onConfirm: () => void) => {
    setConfirmModal({
      isOpen: true,
      title,
      message,
      onConfirm: () => {
        onConfirm();
        setConfirmModal(null);
      }
    });
  };

  // Password-protection security management states
  const [isAuthRequired, setIsAuthRequired] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState("");
  const [authChecking, setAuthChecking] = useState(true);
  const [authError, setAuthError] = useState("");
  
  // States for password setting modal/form
  const [isSettingPasswordModalOpen, setIsSettingPasswordModalOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    oldPassword: "",
    newPassword: "",
    confirmPassword: ""
  });

  // Playback Export config builder parameters
  const [exportParams, setExportParams] = useState({
    status: "active",
    limit: "",
  });

  // Unique lists computed from all active live sources
  const allUniqueIspOptions = useMemo(() => {
    const list = new Set<string>();
    channels.forEach(ch => {
      if (ch.sources) {
        ch.sources.forEach(src => {
          if (src.isp) list.add(src.isp);
        });
      }
    });
    return Array.from(list);
  }, [channels]);

  
  const filteredGlobalSources = useMemo(() => {
    const list: any[] = [];
    channels.forEach((ch) => {
      if (ch.sources) {
        ch.sources.forEach((src) => {
          list.push({
            ...src,
            channelId: ch.id,
            channelName: ch.name,
            channelLogo: ch.logo,
            channelDisabled: ch.disabled,
            channelGroupIds: ch.tagIds || ch.groupIds || []
          });
        });
      }
    });

    return list.filter((item) => {
      const query = globalSourceSearch.trim().toLowerCase();
      const matchesText = !query || 
        item.channelName.toLowerCase().includes(query) || 
        item.url.toLowerCase().includes(query) || 
        
        false;

      const matchesIsp = true;
            const matchesStatus = globalSourceStatus === "all" || item.status === globalSourceStatus;

      return matchesText && matchesIsp  && matchesStatus;
    });
  }, [channels, globalSourceSearch, globalSourceStatus]);

  const slicedGlobalSources = useMemo(() => {
    return filteredGlobalSources.slice(0, globalSourcePage * SOURCES_PER_PAGE);
  }, [filteredGlobalSources, globalSourcePage]);

  // Backup-specific React States and Functions
  const [backups, setBackups] = useState<any[]>([]);
  const [backupLoading, setBackupLoading] = useState(false);
  const [manualBackupTag, setManualBackupTag] = useState("");
  const [backupCompress, setBackupCompress] = useState(true);

  const fetchBackups = async () => {
    setBackupLoading(true);
    try {
      const res = await fetch("/api/backups");
      if (res.ok) {
        const data = await res.json();
        setBackups(data.backups || []);
      } else {
        showFeedback("error", "加载备份列表失败");
      }
    } catch (err) {
      showFeedback("error", "连接备份接口通信故障");
    } finally {
      setBackupLoading(false);
    }
  };

  const createBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tag: manualBackupTag, compress: backupCompress })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const ratioText = data.isCompressed && data.compressionRatio ? ` [已节省 ${data.compressionRatio}% 空间]` : "";
        showFeedback("success", `备份已成功建立！(备注: ${data.tag})${ratioText}`);
        setManualBackupTag("");
        fetchBackups();
      } else {
        showFeedback("error", data.error || "创建备份失败");
      }
    } catch (err) {
      showFeedback("error", "提交备份任务中途中断");
    }
  };

  const restoreBackup = async (filename: string, isCompressed?: boolean) => {
    triggerConfirm(
      "请确认覆盖当前全量数据？",
      `您确定要将数据恢复至备份 [${filename}] 吗？${isCompressed ? "（系统将自动解压 Gzip 快照）" : ""}恢复操作将完全覆盖现有的所有频道别名、播放线路、分组和自动同步任务，数据覆盖不可取消。当前版本系统已为您自动暂存一个应急压缩防丢包。`,
      async () => {
        try {
          const res = await fetch("/api/backups/restore", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ filename })
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showFeedback("success", "系统成功恢复！所有播放频道、订阅和运行数据已刷新。");
            await fetchData();
            fetchBackups();
          } else {
            showFeedback("error", data.error || "恢复备份失败");
          }
        } catch (err) {
          showFeedback("error", "连接服务器恢复备份失败");
        }
      }
    );
  };

  const deleteBackup = async (filename: string) => {
    triggerConfirm(
      "危险：删除备份文件？",
      `您确定要永久删除备份 [${filename}] 吗？删除后将无法通过此备份找回数据，此操作不可逆，请谨慎操作。`,
      async () => {
        try {
          const res = await fetch(`/api/backups/${encodeURIComponent(filename)}`, {
            method: "DELETE"
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showFeedback("success", "备份已完全删除");
            fetchBackups();
          } else {
            showFeedback("error", data.error || "删除备份失败");
          }
        } catch (err) {
          showFeedback("error", "连接服务器删除备份失败");
        }
      }
    );
  };

  const handleUploadBackupLocal = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    try {
      const isGzFile = file.name.endsWith(".gz") || file.name.endsWith(".json.gz");
      let parsed: any = null;
      let rawContentToSend = "";
      let isBase64 = false;

      if (isGzFile) {
        // Try browser decompression via DecompressionStream
        try {
          if (typeof DecompressionStream !== "undefined") {
            const ds = new DecompressionStream("gzip");
            const decompressedStream = file.stream().pipeThrough(ds);
            const response = new Response(decompressedStream);
            const decompressedText = await response.text();
            parsed = JSON.parse(decompressedText);
            rawContentToSend = decompressedText;
          }
        } catch (decompErr) {
          console.warn("[Upload Backup] Client-side gunzip failed, fallback to base64 server decode:", decompErr);
        }

        // If client decompression wasn't available or failed, read as base64 for server-side gunzip
        if (!parsed) {
          const arrayBuf = await file.arrayBuffer();
          const bytes = new Uint8Array(arrayBuf);
          let binary = "";
          for (let i = 0; i < bytes.byteLength; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          rawContentToSend = btoa(binary);
          isBase64 = true;
        }
      } else {
        const textTask = await file.text();
        parsed = JSON.parse(textTask);
        rawContentToSend = textTask;
      }

      const channelCount = parsed?.channels?.length ?? "未知数量";
      const groupCount = (parsed?.groups || parsed?.tags)?.length ?? "未知数量";

      triggerConfirm(
        "上传并还原本地备份？",
        `您上传了本地备份文件 [${file.name}]${isGzFile ? "（Gzip 压缩快照包）" : ""}。\n${parsed ? `检测到其中包含 ${channelCount} 个电台频道、${groupCount} 个分组。` : ""}\n您确定要应用此备份覆盖当前系统数据库吗？当前数据将被完全覆写。系统在恢复前依然会为您暂存一份应急压缩防丢包。`,
        async () => {
          try {
            const res = await fetch("/api/backups/restore", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ 
                content: rawContentToSend,
                isBase64
              })
            });
            const data = await res.json();
            if (res.ok && data.success) {
              showFeedback("success", data.message || "本地备份文件还原成功！");
              await fetchData();
              fetchBackups();
            } else {
              showFeedback("error", data.error || "加载本地备份失败");
            }
          } catch (err) {
            showFeedback("error", "服务器还原本地文件通信异常");
          }
        }
      );
    } catch (err: any) {
      showFeedback("error", "解析备份文件失败，请确保您上传的是合法的 .json 或 .json.gz 压缩备份文件: " + err.message);
    } finally {
      // Clear input so same file can be chosen again
      e.target.value = "";
    }
  };

  useEffect(() => {
    if (isAuthenticated && activeTab === "backup") {
      fetchBackups();
    }
  }, [activeTab, isAuthenticated]);

  // Load Channels, Groups & Configurations
  const fetchData = async () => {
    try {
      const [resChannels, resSync, resGroups, resSettings] = await Promise.all([
        fetch("/api/channels?full=true"),
        fetch("/api/sync-configs"),
        fetch("/api/tags"),
        fetch("/api/settings")
      ]);
      if (resChannels.ok) {
        const data = await resChannels.json();
        const normalized = (data || []).map((c: any) => ({
          ...c,
          tagIds: c.tagIds || c.groupIds || []
        }));
        setChannels(normalized);
        if (normalized.length > 0 && !selectedChannel) {
          setSelectedChannel(normalized[0]);
        } else if (selectedChannel) {
          // Keep selection updated
          const fresh = normalized.find((c: Channel) => c.id === selectedChannel.id);
          if (fresh) setSelectedChannel(fresh);
        }
      }
      if (resSync.ok) {
        setSyncConfigs(await resSync.json());
      }
      if (resGroups.ok) {
        setTags(await resGroups.json());
      }
      if (resSettings && resSettings.ok) {
        const settingsData = await resSettings.json();
        setGithubProxy(settingsData.githubProxy || "");
        setGithubProxyInput(settingsData.githubProxy || "");
        setGeminiApiKey(settingsData.geminiApiKey || "");
        setGeminiApiKeyInput(settingsData.geminiApiKey || "");
        
        setAiProvider(settingsData.aiProvider || "openrouter");
        setOpenaiApiKey(settingsData.openaiApiKey || "");
        setOpenaiApiKeyInput(settingsData.openaiApiKey || "");
        setOpenaiBaseUrl(settingsData.openaiBaseUrl || "");
        setOpenaiBaseUrlInput(settingsData.openaiBaseUrl || "");
        setOpenaiModel(settingsData.openaiModel || "");
        setOpenaiModelInput(settingsData.openaiModel || "");
        
        setOpenrouterApiKey(settingsData.openrouterApiKey || "");
        setOpenrouterApiKeyInput(settingsData.openrouterApiKey || "");
        setOpenrouterModel(settingsData.openrouterModel || "google/gemini-2.5-flash:free");
        setOpenrouterModelInput(settingsData.openrouterModel || "google/gemini-2.5-flash:free");
        
        setAutoCreateChannel(settingsData.autoCreateChannel !== false);
        if (Array.isArray(settingsData.streamUrlMatchRules)) {
          setStreamUrlRulesDraft(JSON.stringify(settingsData.streamUrlMatchRules, null, 2));
        }
        if (Array.isArray(settingsData.defaultStreamUrlMatchRules)) {
          setDefaultStreamUrlRules(settingsData.defaultStreamUrlMatchRules);
        }
      }
      await fetchEpgSourcesInternal();
    } catch (err) {
      showFeedback("error", "连接服务器读取数据失败");
    } finally {
      setLoading(false);
    }
  };

  const fetchEpgSourcesInternal = async () => {
    try {
      const res = await fetch("/api/epg-sources");
      if (res.ok) {
        setEpgSources(await res.json());
      }
    } catch (err) {
      console.error("Failed to load EPG sources", err);
    }
  };

  const fetchEpgSources = async () => {
    setIsEpgLoading(true);
    await fetchEpgSourcesInternal();
    setIsEpgLoading(false);
  };

  // Adaptive, resilient polling for testing status
  useEffect(() => {
    if (!isAuthenticated) return;
    fetchData();
    
    let timerId: any = null;
    let isMounted = true;

    const poll = async () => {
      try {
        const res = await fetch("/api/sources/test-status");
        if (!isMounted) return;
        
        if (res.ok) {
          const statusData = await res.json() as TestStatus;
          setTestingStatus(statusData);
          if (statusData.status === "running") {
            // Refresh channel data live to show checked progress
            const resChannels = await fetch("/api/channels?full=true");
            if (resChannels.ok && isMounted) {
              const data = await resChannels.json();
              const normalized = (data || []).map((c: any) => ({
                ...c,
                tagIds: c.tagIds || c.groupIds || []
              }));
              setChannels(normalized);
            }
          }
          // Poll every 2s when running, else every 10s when idle
          const nextInterval = statusData.status === "running" ? 2000 : 10000;
          timerId = setTimeout(poll, nextInterval);
        } else {
          timerId = setTimeout(poll, 10000);
        }
      } catch (err) {
        if (isMounted) {
          // Log as a warning instead of a noisy console error to avoid triggering test failures during server restarts
          console.warn("Could not retrieve speed test status (offline or server restarting). Retrying in 10s...");
          timerId = setTimeout(poll, 10000);
        }
      }
    };

    // Initial check after loading
    timerId = setTimeout(poll, 1500);

    return () => {
      isMounted = false;
      if (timerId) clearTimeout(timerId);
    };
  }, [isAuthenticated]);

  const detectClientIpInfo = async (silent = false) => {
    setIsDetectingIp(true);
    try {
      const res = await fetch("/api/sources/detect-ip");
      if (res.ok) {
        const info = await res.json();
        if (info.ip) setDetectedIp(info.ip);
        
        
        if (!silent) {
          showFeedback("success", `智能识别本地网络成功！检测到 IP: ${info.ip}，网络归属 []`);
        }
      } else {
        if (!silent) showFeedback("error", "智能网络感探测接口被拒绝");
      }
    } catch (e) {
      if (!silent) showFeedback("error", "无法自动匹配当前设备本地的省份/运营商线路，本轮请手动选择");
    } finally {
      setIsDetectingIp(false);
    }
  };

  useEffect(() => {
    detectClientIpInfo(true);
  }, []);

  const showFeedback = (type: "success" | "error" | "info", text: string) => {
    setFeedbackMsg({ type, text });
    setTimeout(() => {
      setFeedbackMsg(null);
    }, 4500);
  };

  // Setup automated global fetch interceptor via a local scoped fetch function
  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : (input instanceof Request ? input.url : String(input));
    if (url.startsWith("/api/")) {
      const password = localStorage.getItem("radio_admin_password") || "";
      const headers = new Headers(init?.headers || {});
      if (password) {
        headers.set("x-admin-password", password);
      }
      const updatedInit = {
        ...init,
        headers,
      };
      const response = await window.fetch(input, updatedInit);
      
      // If server responds with 401 Unauthorized because of password requirement, trigger authentication prompt
      if (response.status === 401 && !url.includes("/api/auth/verify") && !url.includes("/api/auth/status")) {
        setIsAuthenticated(false);
        setIsAuthRequired(true);
      }
      return response;
    }
    return window.fetch(input, init);
  };

  const checkAuthStatus = async (retryCount = 0) => {
    try {
      const res = await fetch("/api/auth/status");
      if (res.ok) {
        const data = await res.json();
        if (data.passwordSet) {
          setIsAuthRequired(true);
          const savedPwd = localStorage.getItem("radio_admin_password") || "";
          if (savedPwd) {
            // Verify stored password
            const verifyRes = await fetch("/api/auth/verify", {
               method: "POST",
               headers: { "Content-Type": "application/json" },
               body: JSON.stringify({ password: savedPwd })
            });
            if (verifyRes.ok) {
              setIsAuthenticated(true);
            } else {
              localStorage.removeItem("radio_admin_password");
              setIsAuthenticated(false);
            }
          } else {
            setIsAuthenticated(false);
          }
        } else {
          setIsAuthRequired(false);
          setIsAuthenticated(true);
        }
        setAuthChecking(false);
      } else {
        setAuthChecking(false);
      }
    } catch (e) {
      console.error(`Auth status query failed (retry ${retryCount})`, e);
      if (retryCount < 5) {
        setTimeout(() => checkAuthStatus(retryCount + 1), 1500);
      } else {
        setAuthChecking(false);
        showFeedback("error", "无法连接到服务器，请刷新页面重试");
      }
    }
  };

  useEffect(() => {
    checkAuthStatus();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    try {
      const verifyRes = await fetch("/api/auth/verify", {
         method: "POST",
         headers: { "Content-Type": "application/json" },
         body: JSON.stringify({ password: adminPasswordInput })
      });
      if (verifyRes.ok) {
        localStorage.setItem("radio_admin_password", adminPasswordInput);
        setIsAuthenticated(true);
        showFeedback("success", "解锁成功！欢迎回到 电台 管理终端");
        setAdminPasswordInput("");
        fetchData();
      } else {
         const err = await verifyRes.json();
         setAuthError(err.error || "密码错误，请重新输入");
      }
    } catch (e) {
      setAuthError("无法连接到主服务器，请检查网络后再试");
    }
  };

  const saveAiSettings = async () => {
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ 
          aiProvider,
          geminiApiKey: geminiApiKeyInput,
          openaiApiKey: openaiApiKeyInput,
          openaiBaseUrl: openaiBaseUrlInput,
          openaiModel: openaiModelInput,
          openrouterApiKey: openrouterApiKeyInput,
          openrouterModel: openrouterModelInput
        })
      });
      if (res.ok) {
        const data = await res.json();
        setGeminiApiKey(data.geminiApiKey || "");
        setGeminiApiKeyInput(data.geminiApiKey || "");
        
        setAiProvider(data.aiProvider || "openrouter");
        setOpenaiApiKey(data.openaiApiKey || "");
        setOpenaiApiKeyInput(data.openaiApiKey || "");
        setOpenaiBaseUrl(data.openaiBaseUrl || "");
        setOpenaiBaseUrlInput(data.openaiBaseUrl || "");
        setOpenaiModel(data.openaiModel || "");
        setOpenaiModelInput(data.openaiModel || "");
        
        setOpenrouterApiKey(data.openrouterApiKey || "");
        setOpenrouterApiKeyInput(data.openrouterApiKey || "");
        setOpenrouterModel(data.openrouterModel || "google/gemini-2.5-flash:free");
        setOpenrouterModelInput(data.openrouterModel || "google/gemini-2.5-flash:free");
        
        showFeedback("success", "AI 接口配置已成功保存！");
      } else {
        showFeedback("error", "保存 AI 配置失败");
      }
    } catch (e) {
      showFeedback("error", "网络请求异常，保存 AI 配置失败");
    }
  };

  const saveGithubProxy = async () => {
    setIsSavingProxy(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ githubProxy: githubProxyInput })
      });
      if (res.ok) {
        const data = await res.json();
        setGithubProxy(data.githubProxy || "");
        setGithubProxyInput(data.githubProxy || "");
        showFeedback("success", "GitHub 代理加速配置已成功保存！");
      } else {
        showFeedback("error", "保存 GitHub 代理加速配置失败");
      }
    } catch (e) {
      showFeedback("error", "网络请求异常，保存代理配置失败");
    } finally {
      setIsSavingProxy(false);
    }
  };

  // ==================== 直播源 URL → 平台 ID 匹配规则 ====================
  const [streamUrlRulesDraft, setStreamUrlRulesDraft] = useState<string>("");
  const [defaultStreamUrlRules, setDefaultStreamUrlRules] = useState<any[]>([]);
  const [isSavingStreamUrlRules, setIsSavingStreamUrlRules] = useState(false);

  const handleSaveStreamUrlRules = async () => {
    setIsSavingStreamUrlRules(true);
    try {
      let parsed: any;
      try {
        parsed = JSON.parse(streamUrlRulesDraft);
      } catch (err: any) {
        showFeedback("error", "规则不是合法 JSON：" + err.message);
        return;
      }
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ streamUrlMatchRules: parsed })
      });
      const data = await res.json();
      if (!res.ok) {
        showFeedback("error", data.error || "保存直播源匹配规则失败");
        return;
      }
      if (Array.isArray(data.streamUrlMatchRules)) {
        setStreamUrlRulesDraft(JSON.stringify(data.streamUrlMatchRules, null, 2));
      }
      showFeedback("success", "直播源匹配规则已保存");
    } catch {
      showFeedback("error", "网络异常，保存规则失败");
    } finally {
      setIsSavingStreamUrlRules(false);
    }
  };

  const handleResetStreamUrlRules = () => {
    if (defaultStreamUrlRules.length === 0) return;
    setStreamUrlRulesDraft(JSON.stringify(defaultStreamUrlRules, null, 2));
    showFeedback("info", "已恢复默认规则，点击保存后生效");
  };

  const handleToggleAutoCreateChannel = async (val: boolean) => {
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ autoCreateChannel: val })
      });
      if (res.ok) {
        const data = await res.json();
        setAutoCreateChannel(data.autoCreateChannel !== false);
        showFeedback("success", `全局设置已更新：自动同步时${val ? "允许" : "静默禁止"}新建频道`);
      } else {
        showFeedback("error", "更新全局设置失败");
      }
    } catch (e) {
      showFeedback("error", "网络连接异常，更新设置失败");
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      showFeedback("error", "两次输入的新密码不一致，请重试");
      return;
    }
    
    try {
      const res = await fetch("/api/auth/set-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          oldPassword: passwordForm.oldPassword,
          newPassword: passwordForm.newPassword
        })
      });
      
      const data = await res.json();
      if (res.ok && data.success) {
        showFeedback("success", data.message || "密码操作成功！");
        if (passwordForm.newPassword) {
          localStorage.setItem("radio_admin_password", passwordForm.newPassword);
          setIsAuthRequired(true);
          setIsAuthenticated(true);
        } else {
          localStorage.removeItem("radio_admin_password");
          setIsAuthRequired(false);
          setIsAuthenticated(true);
        }
        setIsSettingPasswordModalOpen(false);
        setPasswordForm({ oldPassword: "", newPassword: "", confirmPassword: "" });
      } else {
        showFeedback("error", data.error || "原密码校验失败");
      }
    } catch (e) {
      showFeedback("error", "提交密码设置任务超时或失败");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("radio_admin_password");
    setIsAuthenticated(false);
    setIsSettingPasswordModalOpen(false);
    showFeedback("info", "已成功退出当前管理会话。已加锁。");
  };

  // Trigger Bulk Async Speed check on host
  const triggerConcurrentBulkTest = async () => {
    try {
      showFeedback("info", "大批量多线程测速接口已调用，后台运行中...");
      const res = await fetch("/api/sources/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          concurrency: 8
        })
      });
      const data = await res.json();
      if (res.ok) {
        showFeedback("success", data.message || "批量测速任务已在后台排队启动");
      } else {
        showFeedback("error", data.error || "测速启动失败");
      }
    } catch (e) {
      showFeedback("error", "网络请求出错，无法开始并发测速");
    }
  };

  // Cancel running test
  const cancelTest = async () => {
    try {
      const res = await fetch("/api/sources/test-cancel", { method: "POST" });
      if (res.ok) {
        showFeedback("info", "测速任务已发出中断指令");
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Channel CRUD Handlers
  const handleSaveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const method = editingChannel ? "PUT" : "POST";
      const endpoint = editingChannel ? `/api/channels/${editingChannel.id}` : "/api/channels";

      let finalGroupIds = [...channelForm.groupIds];

      // Support dynamic creation of new free-text groups
      if (channelForm.newGroupsString.trim()) {
        const listNewNames = channelForm.newGroupsString
          .split(/[,;，；、/|\\+&\s]+/)
          .map(s => s.trim().replace(/^[,\s，;；:：、]+|[,\s，;；:：、]+$/g, ""))
          .filter(Boolean);

        for (const newName of listNewNames) {
          let matchedGroup = tags.find(g => g.name.toLowerCase() === newName.toLowerCase());
          if (!matchedGroup) {
            const gRes = await fetch("/api/tags", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name: newName })
            });
            if (gRes.ok) {
              const newG = await gRes.json();
              matchedGroup = newG;
              tags.push(newG); // update client state cache securely
            }
          }
          if (matchedGroup && !finalGroupIds.includes(matchedGroup.id)) {
            finalGroupIds.push(matchedGroup.id);
          }
        }
      }

      const cleanFormName = channelForm.name.trim().replace(/^[,\s，;；:：]+|[,\s，;；:：]+$/g, "");
      const cleanAliases = channelForm.alias
        .split(/[,;，；]/)
        .map(s => s.trim().replace(/^[,\s，;；:：]+|[,\s，;；:：]+$/g, ""))
        .filter(Boolean);

      const payload = {
        name: cleanFormName,
        groupIds: finalGroupIds,
        logo: channelForm.logo,
        alias: cleanAliases,
        epgId: channelForm.epgId,
        description: channelForm.description,
        province: channelForm.province,
        city: channelForm.city,
        category: channelForm.category,
        frequency: channelForm.frequency,
        gain: channelForm.gain,
        disabled: Boolean(channelForm.disabled),
        qingtingId: channelForm.qingtingId,
        radioCnId: channelForm.radioCnId,
        ximalayaId: channelForm.ximalayaId,
        cnrId: channelForm.cnrId
      };

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        showFeedback("success", editingChannel ? "频道修改成功" : "添加频道成功");
        if (selectedChannel && editingChannel && selectedChannel.id === editingChannel.id) {
          setSelectedChannel(prev => prev ? { ...prev, ...payload, disabled: Boolean(payload.disabled) } : null);
        }
        setIsChannelModalOpen(false);
        setEditingChannel(null);
        fetchData();
      } else {
        const err = await res.json();
        showFeedback("error", err.error || "操作频道失败");
      }
    } catch (e) {
      showFeedback("error", "添加/更新频道发生故障");
    }
  };


  
  // ==================== IMPORT PROGRESS ====================
  // 导入进度状态（服务端按 jobId 上报，前端 400ms 轮询）
  const [importProgress, setImportProgress] = useState<{
    filename: string;
    phase: "parsing" | "importing" | "finalizing" | "done" | "error";
    total: number;
    processed: number;
    percent: number;
    elapsed: number;
    channels: number;
    sources: number;
  } | null>(null);

  const runImportWithProgress = async (payload: { content: string; format: string; filename: string }) => {
    const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const startedAt = Date.now();
    setImportProgress({
      filename: payload.filename,
      phase: "parsing",
      total: 0,
      processed: 0,
      percent: 2,
      elapsed: 0,
      channels: 0,
      sources: 0
    });

    let polling = true;
    const pollLoop = (async () => {
      while (polling) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        if (!polling) break;
        try {
          const pollRes = await fetch(`/api/import/progress/${jobId}`);
          const p = await pollRes.json();
          if (!polling) break;
          if (p?.found) {
            const rawPercent = p.total > 0 ? Math.round((p.processed / p.total) * 100) : 5;
            setImportProgress({
              filename: p.filename || payload.filename,
              phase: p.phase,
              total: p.total || 0,
              processed: p.processed || 0,
              percent: p.phase === "done" ? 100 : Math.max(2, Math.min(99, rawPercent)),
              elapsed: Math.round((Date.now() - startedAt) / 1000),
              channels: p.channels || 0,
              sources: p.sources || 0
            });
          }
        } catch {
          // 轮询失败忽略，避免打断导入主流程
        }
      }
    })();

    try {
      const res = await fetch("/api/import/csv-json", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, jobId })
      });
      return await res.json();
    } finally {
      polling = false;
      setImportProgress(null);
      void pollLoop;
    }
  };

  const handleBulkDataImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const name = file.name.toLowerCase();
    const isCsv = name.endsWith(".csv");
    const isJson = name.endsWith(".json");
    if (!isCsv && !isJson) {
       showFeedback("error", "请上传 CSV 或 JSON 格式的文件");
       return;
    }

    const reader = new FileReader();
    reader.onload = async (e) => {
      const content = e.target?.result as string;
      triggerConfirm(
        "批量导入电台数据",
        `您确定要从文件 "${file.name}" 中导入数据吗？大规模 CSV 导入将在后台事务中处理。`,
        async () => {
          showFeedback("info", "开始上传解析...");
          try {
            const result = await runImportWithProgress({
              content,
              format: isCsv ? "csv" : "json",
              filename: file.name
            });
            if (result.error) {
              showFeedback("error", "导入失败: " + result.error);
            } else {
              showFeedback("success", `导入成功！新增 ${result.channels} 个频道，${result.sources} 个播放源。`);
              fetchData();
            }
          } catch (err: any) {
            showFeedback("error", "导入发生网络异常");
          }
        }
      );
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleRadioCnCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      showFeedback("error", "请上传 CSV 格式的 Radio CN 电台列表文件");
      return;
    }

    const reader = new FileReader();
    reader.onload = async (e) => {
      const content = e.target?.result as string;
      triggerConfirm(
        `导入 Radio CN 电台列表`,
        `确定要从 "${file.name}" 中导入 Radio CN 电台数据吗？系统将通过正则表达式智能提取 CSV 中的全部播放源/直播流，自动解析电台名称、所属省份、分类、频率，并完成智能打标与高可用源合并。`,
        async () => {
          showFeedback("info", "正在通过正则解析并导入 Radio CN 数据与播放源...");
          try {
            const result = await runImportWithProgress({
              content,
              format: "csv",
              filename: file.name
            });
            if (result.error) {
              showFeedback("error", "导入失败: " + result.error);
            } else {
              showFeedback("success", result.message || `导入成功！新增 ${result.channels} 个频道，${result.sources} 个播放源。`);
              fetchData();
            }
          } catch (err: any) {
            showFeedback("error", "导入发生网络异常");
          }
        }
      );
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleImportRadioCn = async () => {
    setIsImportingRadioCn(true);
    try {
      const res = await fetch("/api/channels/import-radio-cn", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        showFeedback("success", data.message || "Radio CN 电台数据导入成功");
        fetchData();
      } else {
        showFeedback("error", data.error || "导入 Radio CN 数据失败");
      }
    } catch (err) {
      showFeedback("error", "网络请求异常");
    } finally {
      setIsImportingRadioCn(false);
    }
  };

  
  const handleCsvJsonImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    try {
      const text = await file.text();
      const format = file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'json';
      
      triggerConfirm(
        `导入 ${format.toUpperCase()} 数据`,
        `确认导入 ${file.name} 吗？`,
        async () => {
          showFeedback("info", "正在导入并合并...");
          try {
            const result = await runImportWithProgress({ content: text, format, filename: file.name });
            if (result.error) {
              showFeedback("error", "导入失败: " + result.error);
            } else {
              showFeedback("success", result.message || "导入成功！");
              fetchData();
            }
          } catch (err: any) {
            showFeedback("error", "导入时发生网络异常");
          }
        }
      );
    } catch (e: any) {
       showFeedback("error", "读取文件失败: " + e.message);
    }
    e.target.value = "";
  };

  const handleTVAtlasImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    try {
      const text = await file.text();
      let data = JSON.parse(text);
      if (!Array.isArray(data)) {
        showFeedback("error", "文件格式错误，期待包含频道的 JSON 数组。");
        return;
      }
      
      triggerConfirm(
        "导入 TVAtlas 数据",
        `确认导入这 ${data.length} 个电台频道吗？这将在后台自动合并、去重。`,
        async () => {
          showFeedback("info", "开始导入并合并...");
          try {
            const res = await fetch("/api/channels/import-tvatlas", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(data)
            });
            const result = await res.json();
            if (result.error) {
              showFeedback("error", "导入失败: " + result.error);
            } else {
              showFeedback("success", result.message || "导入成功！");
              fetchData();
              
            }
          } catch (err: any) {
            showFeedback("error", "导入时发生网络异常");
          }
        }
      );
    } catch (err) {
      showFeedback("error", "文件解析失败，请确保它是一个合法的 JSON 文件。");
    }
    
    e.target.value = '';
  };

  const handleDeleteChannel = (id: string) => {
    triggerConfirm(
      "移除频道",
      "确定移除此频道以及其包含的所有直播播放源吗？",
      async () => {
        try {
          const res = await fetch(`/api/channels/${id}`, { method: "DELETE" });
          if (res.ok) {
            showFeedback("success", "频道删除成功");
            if (selectedChannel?.id === id) {
              setSelectedChannel(null);
            }
            fetchData();
          } else {
            showFeedback("error", "删除失败");
          }
        } catch (e) {
          showFeedback("error", "网络超时");
        }
      }
    );
  };

  const handleBatchDelete = () => {
    if (selectedChannelIds.length === 0) {
      showFeedback("info", "请先选择要删除的频道");
      return;
    }
    triggerConfirm(
      "批量删除频道",
      `确定批量删除选中的 ${selectedChannelIds.length} 个频道吗？这将同时清理关联的所有直播播放源并无法撤销！`,
      async () => {
        try {
          const res = await fetch("/api/channels/batch-delete", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ channelIds: selectedChannelIds })
          });
          if (res.ok) {
            showFeedback("success", `成功批量删除 ${selectedChannelIds.length} 个频道`);
            setSelectedChannelIds([]);
            setSelectedChannel(null);
            fetchData();
          } else {
            const err = await res.json();
            showFeedback("error", err.error || "批量删除失败");
          }
        } catch (e) {
          showFeedback("error", "网络超时");
        }
      }
    );
  };

  const handleBatchMerge = () => {
    if (selectedChannelIds.length < 2) {
      showFeedback("info", "合并频道功能需要至少选择 2 个频道项目");
      return;
    }
    const selectedList = channels.filter(ch => selectedChannelIds.includes(ch.id));
    if (selectedList.length < 2) {
      showFeedback("info", "未找到足够的待合并频道项目");
      return;
    }
    // 默认推选有效数据最完备的电台作为默认选中的基础电台
    const sorted = [...selectedList].sort((a, b) => {
      let scoreA = (a.sources?.length || 0) * 2 + (a.logo ? 5 : 0) + (a.epgId ? 3 : 0) + (a.qingtingId ? 3 : 0);
      let scoreB = (b.sources?.length || 0) * 2 + (b.logo ? 5 : 0) + (b.epgId ? 3 : 0) + (b.qingtingId ? 3 : 0);
      return scoreB - scoreA;
    });
    setMergeBaseChannelId(sorted[0]?.id || selectedChannelIds[0]);
    setIsMergeModalOpen(true);
  };

  const executeChannelMerge = async () => {
    if (!mergeBaseChannelId) {
      showFeedback("error", "请选择一个基础电台");
      return;
    }
    setIsMergingChannels(true);
    try {
      const res = await fetch("/api/channels/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelIds: selectedChannelIds,
          baseChannelId: mergeBaseChannelId
        })
      });
      const data = await res.json();
      if (res.ok) {
        showFeedback("success", data.message || "电台合并已成功完成！");
        setIsMergeModalOpen(false);
        setSelectedChannelIds([]);
        setSelectedChannel(null);
        fetchData();
      } else {
        showFeedback("error", data.error || "合并电台操作失败");
      }
    } catch (e) {
      showFeedback("error", "网络连接超时，请稍后重试");
    } finally {
      setIsMergingChannels(false);
    }
  };

  const openBatchGroupModal = () => {
    if (selectedChannelIds.length === 0) {
      showFeedback("info", "请先选择需要编辑标签的频道");
      return;
    }
    setBatchGroupForm({ tagIds: [], mode: "append" });
    setIsBatchGroupModalOpen(true);
  };

  const handleBatchGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedChannelIds.length === 0) return;
    if (batchGroupForm.tagIds.length === 0) {
      showFeedback("error", "请至少选择一个分组");
      return;
    }

    try {
      const res = await fetch("/api/channels/batch-tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelIds: selectedChannelIds,
          groupIds: batchGroupForm.tagIds,
          mode: batchGroupForm.mode
        })
      });

      if (res.ok) {
        showFeedback("success", `成功将已选的 ${selectedChannelIds.length} 个频道的分组更新`);
        setIsBatchGroupModalOpen(false);
        setSelectedChannelIds([]);
        fetchData();
      } else {
        const err = await res.json();
        showFeedback("error", err.error || "批量设置分组失败");
      }
    } catch (e) {
      showFeedback("error", "网络连接异常");
    }
  };

  const handleBatchRemoveFromGroup = async () => {
    if (selectedChannelIds.length === 0) return;
    const activeGroup = tags.find(g => g.name === selectedCategory);
    if (!activeGroup) {
      showFeedback("error", "当前未选定具体分组，无法执行移除操作");
      return;
    }

    triggerConfirm(
      "从当前分组移除",
      `确定要将选中的 ${selectedChannelIds.length} 个项目从 [${activeGroup.name}] 分组中移除吗？`,
      async () => {
        try {
          const res = await fetch("/api/channels/batch-remove-tag", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              channelIds: selectedChannelIds,
              groupId: activeGroup.id
            })
          });

          if (res.ok) {
            showFeedback("success", `已成功将 ${selectedChannelIds.length} 个频道从 [${activeGroup.name}] 分组中移除`);
            setSelectedChannelIds([]);
            fetchData();
          } else {
            const err = await res.json();
            showFeedback("error", err.error || "从分组移除失败");
          }
        } catch (e) {
          showFeedback("error", "网络连接异常");
        }
      }
    );
  };

  // Batch Province Auto-Tagging Helpers
  const openBatchProvinceTagModal = (targetIds?: string[]) => {
    if (targetIds && targetIds.length > 0) {
      setBatchProvinceTarget("selected");
    } else {
      setBatchProvinceTarget("all");
    }
    setBatchProvinceOverwrite(false);
    setBatchProvinceResult(null);
    setIsBatchProvinceModalOpen(true);
  };

  const handleBatchProvinceTag = async () => {
    setIsBatchProvinceProcessing(true);
    try {
      const ids = batchProvinceTarget === "selected" ? selectedChannelIds : undefined;
      const res = await fetch("/api/channels/batch-province-tag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelIds: ids && ids.length > 0 ? ids : undefined,
          overwrite: batchProvinceOverwrite
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setBatchProvinceResult(data);
        showFeedback("success", data.message);
        await fetchData();
      } else {
        showFeedback("error", data.error || "批量分析省市电台失败");
      }
    } catch (e: any) {
      showFeedback("error", "网络请求异常: " + (e.message || ""));
    } finally {
      setIsBatchProvinceProcessing(false);
    }
  };

  const handleInitProvinces = async () => {
    setIsInitializingProvinces(true);
    try {
      const res = await fetch("/api/tags/init-provinces", {
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showFeedback("success", data.message);
        await fetchData();
      } else {
        showFeedback("error", data.error || "初始化省名标签库失败");
      }
    } catch (e) {
      showFeedback("error", "网络连接异常");
    } finally {
      setIsInitializingProvinces(false);
    }
  };

  const handleCleanupUnusedTags = async () => {
    triggerConfirm(
      "清理无关联空标签",
      "确定要清理所有未关联任何电台的标签吗？系统内置的保护标签（如'其它'等）将保留。",
      async () => {
        setIsCleaningUnusedTags(true);
        try {
          const res = await fetch("/api/tags/cleanup-unused", {
            method: "POST",
            headers: { "Content-Type": "application/json" }
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showFeedback("success", data.message);
            await fetchData();
          } else {
            showFeedback("error", data.error || "清理空标签失败");
          }
        } catch (e) {
          showFeedback("error", "网络连接异常");
        } finally {
          setIsCleaningUnusedTags(false);
        }
      }
    );
  };

  const handleQuickCreateTagForChannelModal = async () => {
    const name = channelModalNewTagName.trim();
    if (!name) return;
    setIsCreatingChannelModalTag(true);
    try {
      const res = await fetch("/api/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name })
      });
      const data = await res.json();
      if (res.ok && data.id) {
        if (!channelForm.groupIds.includes(data.id)) {
          setChannelForm(prev => ({ ...prev, groupIds: [...prev.groupIds, data.id] }));
        }
        setChannelModalNewTagName("");
        showFeedback("success", `已创建并勾选标签: ${data.name}`);
        await fetchData();
      } else {
        showFeedback("error", data.error || "创建标签失败");
      }
    } catch (e) {
      showFeedback("error", "网络连接异常");
    } finally {
      setIsCreatingChannelModalTag(false);
    }
  };

  const handleQuickCreateTagForBatchModal = async () => {
    const name = batchModalNewTagName.trim();
    if (!name) return;
    setIsCreatingBatchModalTag(true);
    try {
      const res = await fetch("/api/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name })
      });
      const data = await res.json();
      if (res.ok && data.id) {
        if (!batchGroupForm.tagIds.includes(data.id)) {
          setBatchGroupForm(prev => ({ ...prev, tagIds: [...(prev.tagIds || []), data.id] }));
        }
        setBatchModalNewTagName("");
        showFeedback("success", `已创建并勾选标签: ${data.name}`);
        await fetchData();
      } else {
        showFeedback("error", data.error || "创建标签失败");
      }
    } catch (e) {
      showFeedback("error", "网络连接异常");
    } finally {
      setIsCreatingBatchModalTag(false);
    }
  };

  const handleBatchSourceDelete = () => {
    if (!selectedChannel) return;
    if (selectedSourceIds.length === 0) {
      showFeedback("info", "请先选择要删除的直播线路");
      return;
    }
    triggerConfirm(
      "批量删除直播线路",
      `确定批量删除选中的 ${selectedSourceIds.length} 条直播线路吗？此操作无法撤销！`,
      async () => {
        try {
          const res = await fetch(`/api/channels/${selectedChannel.id}/sources/batch-delete`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sourceIds: selectedSourceIds })
          });
          if (res.ok) {
            showFeedback("success", `成功批量删除 ${selectedSourceIds.length} 条播放线路`);
            setSelectedSourceIds([]);
            fetchData();
          } else {
            const err = await res.json();
            showFeedback("error", err.error || "批量删除失败");
          }
        } catch (e) {
          showFeedback("error", "网络超时");
        }
      }
    );
  };

  const openBatchSourceEditModal = () => {
    if (selectedSourceIds.length === 0) {
      showFeedback("info", "请先选择需要编辑的直播线路");
      return;
    }
    // batch form initialization logic removed if it only had isp
    setIsBatchSourceModalOpen(true);
  };

  const handleBatchSourceUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChannel || selectedSourceIds.length === 0) return;
    if (false) {
      showFeedback("error", "修改项不能为空");
      return;
    }

    try {
      const res = await fetch(`/api/channels/${selectedChannel.id}/sources/batch-update`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceIds: selectedSourceIds,
                    
        })
      });

      if (res.ok) {
        showFeedback("success", `成功批量更新选中的 ${selectedSourceIds.length} 条直播线路`);
        setIsBatchSourceModalOpen(false);
        setSelectedSourceIds([]);
        fetchData();
      } else {
        const err = await res.json();
        showFeedback("error", err.error || "批量更新播放线路失败");
      }
    } catch (e) {
      showFeedback("error", "网络连接异常");
    }
  };

  const handleGlobalBatchDelete = () => {
    if (selectedGlobalSourceIds.length === 0) {
      showFeedback("info", "请先选择需要批量删除的线路");
      return;
    }
    triggerConfirm(
      "批量删除全球直播线路",
      `确定要永久删除选中的 ${selectedGlobalSourceIds.length} 条播放线路吗？此操作涉及多个频道，删除后无法挽回！`,
      async () => {
        try {
          const res = await fetch("/api/sources/global-batch-delete", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sourceIds: selectedGlobalSourceIds })
          });
          if (res.ok) {
            const data = await res.json();
            showFeedback("success", `成功跨频道批量删除了 ${data.count} 条播放线路`);
            setSelectedGlobalSourceIds([]);
            fetchData();
          } else {
            const err = await res.json();
            showFeedback("error", err.error || "全域批量删除失败");
          }
        } catch (e) {
          showFeedback("error", "网络超时或连接异常");
        }
      }
    );
  };

  const handleGlobalBatchUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedGlobalSourceIds.length === 0) return;
    if (false && !batchGlobalSourceForm.status) {
      showFeedback("error", "修改项不能为空");
      return;
    }

    try {
      const res = await fetch("/api/sources/global-batch-update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceIds: selectedGlobalSourceIds,
          status: batchGlobalSourceForm.status
        })
      });

      if (res.ok) {
        const data = await res.json();
        showFeedback("success", `成功跨频道更新了 ${data.count} 条直播线路的属性配置`);
        setIsBatchGlobalSourceModalOpen(false);
        setSelectedGlobalSourceIds([]);
        fetchData();
      } else {
        const err = await res.json();
        showFeedback("error", err.error || "全域批量更新失败");
      }
    } catch (e) {
      showFeedback("error", "网络连接故障");
    }
  };

  const handleGlobalBatchTest = async () => {
    if (selectedGlobalSourceIds.length === 0) {
      showFeedback("info", "请先选择需要测速的线路");
      return;
    }
    try {
      const res = await fetch("/api/sources/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceIds: selectedGlobalSourceIds })
      });
      if (res.ok) {
        showFeedback("success", `已成功对已选的 ${selectedGlobalSourceIds.length} 条全球线路启动多线程测速排队中`);
        setSelectedGlobalSourceIds([]);
      } else {
        const err = await res.json();
        showFeedback("error", err.error || "测速任务提交失败");
      }
    } catch (e) {
      showFeedback("error", "发起测速请求异常");
    }
  };

  const runClientSideProbeTest = async () => {
    let listToTest = selectedGlobalSourceIds.length > 0
      ? filteredGlobalSources.filter((s) => selectedGlobalSourceIds.includes(s.id))
      : filteredGlobalSources;

    if (clientTestOnlyActive) {
      listToTest = listToTest.filter((s) => s.status === "active" || s.status === "unknown" || s.status === "checking");
    }

    if (listToTest.length === 0) {
      showFeedback("info", "当前匹配的可测速线路为空 (如果是首次集成，请先导入直播源)");
      return;
    }

    setIsClientTesting(true);
    setClientTestProgress(0);
    setClientTestTotal(listToTest.length);
    setClientTestResults([]);

    const queue = [...listToTest];
    const resultsTemp: { sourceId: string; channelId: string; url: string; status: "active" | "inactive"; latency: number }[] = [];
    let processedCount = 0;

    const runWorker = async () => {
      while (queue.length > 0) {
        const item = queue.shift();
        if (!item) continue;

        const startTime = Date.now();
        const controller = new AbortController();
        const timer = setTimeout(() => {
          controller.abort();
        }, 2500); // 2.5s Timeout limit to keep feedback fast

        let status: "active" | "inactive" = "inactive";
        let latency = 9999;

        try {
          // Bypassing cors errors for active checking
          await fetch(item.url, {
            method: "GET",
            mode: "no-cors",
            cache: "no-cache",
            signal: controller.signal
          });
          clearTimeout(timer);
          latency = Date.now() - startTime;
          status = "active";
        } catch (err: any) {
          clearTimeout(timer);
          // If the request was aborted, it means true offline/timeout.
          // But if error is raised due to CORS restriction, it means the host responded fine!
          if (err && err.name !== "AbortError") {
            latency = Date.now() - startTime;
            status = "active";
          }
        }

        resultsTemp.push({
          sourceId: item.id,
          channelId: item.channelId,
          url: item.url,
          status,
          latency: status === "active" ? latency : 9999
        });

        processedCount++;
        setClientTestProgress(processedCount);
        setClientTestResults([...resultsTemp]);
      }
    };

    const countOfThreads = Math.min(clientThreadCount, listToTest.length);
    const pool = Array.from({ length: countOfThreads }, runWorker);
    await Promise.all(pool);

    setIsClientTesting(false);
    showFeedback("success", `本地局域网探针测速完成！共评估出 ${resultsTemp.filter(r => r.status === "active").length} 条活跃源。请点按 [同步本地评估报告到云端] 按钮使生效！`);
  };

  const submitClientSideProbeTest = async () => {
    if (clientTestResults.length === 0) {
      showFeedback("error", "暂无可用于同步的测试结果");
      return;
    }

    try {
      const res = await fetch("/api/sources/client-test-results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          results: clientTestResults,
                    
        })
      });

      if (res.ok) {
        showFeedback("success", `已完美回传 ${clientTestResults.length} 条本地探针检测性能到主服务器，直播源数据库配置已完成热更新`);
        setClientTestResults([]);
        setClientTestProgress(0);
        setClientTestTotal(0);
        fetchData();
      } else {
        const err = await res.json();
        showFeedback("error", err.error || "回传测试数据被拒绝");
      }
    } catch (_) {
      showFeedback("error", "无法连接远端云服务器接口");
    }
  };

  const openChannelCreate = () => {
    setEditingChannel(null);
    setAiRecommends([]);
    setAiRecommendError("");
    setAiLogoCandidates([]);
    setAiCategorySuggestions([]);
    setChannelForm({
      name: "",
      groupIds: tags.length > 0 ? [tags[0].id] : [],
      newGroupsString: "",
      logo: "https://vfiles.gtimg.cn/vupload/20210729/cf2b0d1627514936398.png",
      alias: "",
      epgId: "",
      description: "",
      province: "",
      city: "",
      category: "",
      frequency: "",
      gain: 1,
      disabled: false,
      qingtingId: "",
      radioCnId: "",
      ximalayaId: "",
      cnrId: ""
    });
    setIsChannelModalOpen(true);
  };

  const openChannelEdit = (ch: Channel) => {
    setEditingChannel(ch);
    setAiRecommends([]);
    setAiRecommendError("");
    setAiLogoCandidates([]);
    setAiCategorySuggestions([]);
    setChannelForm({
      name: ch.name || "",
      groupIds: ch.tagIds || ch.groupIds || [],
      newGroupsString: "",
      logo: ch.logo || "",
      alias: ch.alias ? ch.alias.join(", ") : "",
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
      cnrId: ch.cnrId || ""
    });
    setIsChannelModalOpen(true);
  };

  const handleToggleChannelDisabled = async (ch: Channel) => {
    try {
      const res = await fetch(`/api/channels/${ch.id}/toggle-disabled`, {
        method: "POST"
      });
      if (res.ok) {
        const data = await res.json();
        showFeedback("success", data.message || "频道状态已更新");
        fetchData();
        if (selectedChannel?.id === ch.id) {
          setSelectedChannel(prev => prev ? { ...prev, disabled: !prev.disabled } : null);
        }
      } else {
        showFeedback("error", "修改频道停播状态失败");
      }
    } catch (e) {
      showFeedback("error", "网络请求异常");
    }
  };

  const handleBatchSetDisabled = async (disabled: boolean) => {
    if (selectedChannelIds.length === 0) return;
    try {
      const res = await fetch("/api/channels/batch-set-disabled", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelIds: selectedChannelIds, disabled })
      });
      if (res.ok) {
        const data = await res.json();
        showFeedback("success", data.message || "批量状态设置完成");
        fetchData();
        setSelectedChannelIds([]);
      } else {
        showFeedback("error", "批量设置频道状态失败");
      }
    } catch (e) {
      showFeedback("error", "网络通信故障");
    }
  };

  // Live Source CRUD Handlers
  const handleSaveSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChannel) return;
    try {
      const isEdit = !!editingSource;
      const endpoint = isEdit 
        ? `/api/channels/${selectedChannel.id}/sources/${editingSource?.id}`
        : `/api/channels/${selectedChannel.id}/sources`;
      const method = isEdit ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sourceForm)
      });

      if (res.ok) {
        showFeedback("success", isEdit ? "修改线路成功" : "新增线路成功");
        setIsSourceModalOpen(false);
        setEditingSource(null);
        fetchData();
      } else {
        const err = await res.json();
        showFeedback("error", err.error || "操作线路失败");
      }
    } catch (e) {
      showFeedback("error", "操作线路出错");
    }
  };

  const handleDeleteSource = (srcId: string) => {
    if (!selectedChannel) return;
    triggerConfirm(
      "删除直播源线路",
      "确定删除这条直播线源吗？",
      async () => {
        try {
          const res = await fetch(`/api/channels/${selectedChannel.id}/sources/${srcId}`, {
            method: "DELETE"
          });
          if (res.ok) {
            showFeedback("success", "直播线路已删除");
            fetchData();
          } else {
            showFeedback("error", "线路删除失败");
          }
        } catch(e) {
          showFeedback("error", "网络超时");
        }
      }
    );
  };

  const openSourceCreate = () => {
    setEditingSource(null);
    setSourceForm({
      url: "",
      
          });
    setIsSourceModalOpen(true);
  };

  const openSourceEdit = (src: LiveSource) => {
    setEditingSource(src);
    setSourceForm({
      url: src.url || "",
      
          });
    setIsSourceModalOpen(true);
  };

  // Synchronizers CRUD Handlers
  const handleSaveSync = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const isEdit = !!editingSync;
      const method = isEdit ? "PUT" : "POST";
      const endpoint = isEdit ? `/api/sync-configs/${editingSync?.id}` : "/api/sync-configs";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(syncForm)
      });

      if (res.ok) {
        showFeedback("success", isEdit ? "同步订阅保存成功" : "添加同步任务成功");
        setIsSyncModalOpen(false);
        setEditingSync(null);
        fetchData();
      } else {
        const err = await res.json();
        showFeedback("error", err.error || "配置操作失败");
      }
    } catch (e) {
      showFeedback("error", "通信失败");
    }
  };

  const handleDeleteSync = (id: string) => {
    triggerConfirm(
      "删除定时拉取任务",
      "确定移除此自动同步订阅任务么？",
      async () => {
        try {
          const res = await fetch(`/api/sync-configs/${id}`, { method: "DELETE" });
          if (res.ok) {
            showFeedback("success", "订阅已删除");
            fetchData();
          }
        } catch (e) {
           showFeedback("error", "删除发生问题");
        }
      }
    );
  };

  // Export sync subscriptions as JSON file
  const handleExportSubscriptions = async (e: React.MouseEvent) => {
    downloadApiFile("/api/sync-configs/export", "radio_sync_subscriptions.json", e);
  };

  // Import sync subscriptions from JSON payload
  const handleImportSubscriptions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importSubscriptionsContent.trim()) {
      showFeedback("error", "请输入或选择 JSON 订阅配置内容");
      return;
    }
    try {
      let configs: any;
      try {
        configs = JSON.parse(importSubscriptionsContent);
      } catch (parseErr) {
        showFeedback("error", "JSON 格式解析错误，请确认数据排版是否合法");
        return;
      }

      const res = await fetch("/api/sync-configs/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          configs: Array.isArray(configs) ? configs : [configs],
          overwrite: !importSubscriptionsMerge
        })
      });

      if (res.ok) {
        const data = await res.json();
        showFeedback("success", data.message || "成功导入订阅配置");
        setIsImportSubscriptionsOpen(false);
        setImportSubscriptionsContent("");
        fetchData();
      } else {
        const err = await res.json();
        showFeedback("error", err.error || "导入失败");
      }
    } catch (err: any) {
      showFeedback("error", `通信失败: ${err.message || err}`);
    }
  };

  // Local/Quick Backup of subscriptions list
  const handleQuickBackupSubscriptions = () => {
    try {
      localStorage.setItem("radio_sync_configs_backup", JSON.stringify(syncConfigs));
      setIsQuickBackupAvailable(true);
      showFeedback("success", "订阅已成功备份至浏览器缓存 (暂存盘)！");
    } catch (err) {
      showFeedback("error", "快速备份备份失败");
    }
  };

  // Local/Quick Restore of subscriptions list
  const handleQuickRestoreSubscriptions = () => {
    const backupStr = localStorage.getItem("radio_sync_configs_backup");
    if (!backupStr) {
      showFeedback("error", "暂未找到任何备份记录");
      return;
    }
    triggerConfirm(
      "从本地快速备份还原",
      "您确定要从快速备份还原订阅源吗？这将会合并当前的订阅设置。",
      async () => {
        try {
          const res = await fetch("/api/sync-configs/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              configs: JSON.parse(backupStr),
              overwrite: false // Safe merge
            })
          });

          if (res.ok) {
            showFeedback("success", "订阅源快速恢复成功");
            fetchData();
          } else {
            showFeedback("error", "快速恢复订阅失败");
          }
        } catch (e) {
          showFeedback("error", "快速恢复通信异常");
        }
      }
    );
  };

  const triggerManualSyncRun = async (id: string) => {
    showFeedback("info", "已启动远程 URL 下载同步解析流程...");
    try {
      const res = await fetch(`/api/sync-configs/${id}/run`, { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        showFeedback("success", data.message || "手动拉取并同步数据完成");
        fetchData();
      } else {
        showFeedback("error", data.error || "拉取过程产生错误");
      }
    } catch (e) {
      showFeedback("error", "请求异常，请检查 Github URL 是否通畅");
    }
  };

  const triggerBatchSyncAll = async () => {
    if (isBatchSyncing) return;
    setIsBatchSyncing(true);
    showFeedback("info", "正在对所有已启用的订阅源发起批量同步拉取...");
    try {
      const res = await fetch("/api/sync-configs/run-all", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        showFeedback("success", data.message || "批量订阅同步已顺利完成！");
        fetchData();
      } else {
        showFeedback("error", data.error || "批量同步发生服务错误");
      }
    } catch (e) {
      showFeedback("error", "网络连接错误，无法完成批量同步");
    } finally {
      setIsBatchSyncing(false);
    }
  };

  const toggleSyncDisabled = async (id: string, currentDisabled: boolean) => {
    try {
      const res = await fetch(`/api/sync-configs/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disabled: !currentDisabled })
      });
      if (res.ok) {
        showFeedback("success", `已成功${!currentDisabled ? "禁用" : "启用"}该同步配置！`);
        fetchData();
      } else {
        showFeedback("error", "更新同步源状态失败");
      }
    } catch (e) {
      showFeedback("error", "网络连接异常，更改同步源状态失败");
    }
  };

  const openSyncCreate = () => {
    setEditingSync(null);
    setSyncForm({
       name: "",
       url: "",
       type: "m3u",
       autoSync: true,
       syncInterval: 12,
            });
    setIsSyncModalOpen(true);
  };

  // Clean invalid sources
  const cleanupInvalidSources = () => {
    triggerConfirm(
      "一键清理失效线路",
      "这将会一键清理所有在测速中返回失败 (inactive) 的线路。确定继续吗？",
      async () => {
        try {
          const res = await fetch("/api/cleanup/inactive", { method: "POST" });
          const data = await res.json();
          if (res.ok) {
            showFeedback("success", data.message || "失效源清理完成");
            fetchData();
          }
        } catch (err) {
          showFeedback("error", "系统交互错误");
        }
      }
    );
  };

  // File manual import (Upload / Paste text)
  const handlePasteImport = async () => {
    if (!pasteContent.trim()) {
      showFeedback("error", "请先粘贴 M3U 或 TXT 直播源文本内容");
      return;
    }
    setIsImportingText(true);
    try {
      const res = await fetch("/api/import/file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: pasteContent,
          type: pasteType
        })
      });
      const data = await res.json();
      if (res.ok) {
        showFeedback("success", data.message || "直连导入成功");
        setPasteContent("");
        fetchData();
      } else {
        showFeedback("error", data.error || "直连导入解析失败");
      }
    } catch (err) {
      showFeedback("error", "提交至后台出错");
    } finally {
      setIsImportingText(false);
    }
  };

  // EPG Program Matches Viewer
  const lookupEPG = async (channel: Channel) => {
    setEpgLoading(true);
    try {
      const res = await fetch(`/api/epg/guide?channelId=${channel.id}`);
      if (res.ok) {
        const data = await res.json();
        setEpgGuide(data);
      } else {
        showFeedback("error", "没有为该频道匹配到相关的 EPG 信息");
      }
    } catch (err) {
      showFeedback("error", "无法加载 EPG 导视表");
    } finally {
      setEpgLoading(false);
    }
  };

  const runAiEnrich = async () => {
    if (!channelForm.name.trim()) {
      showFeedback("error", "请先填写频道名称");
      return;
    }
    setIsAiEnriching(true);
    try {
      const res = await fetch("/api/channels/ai-enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          name: channelForm.name,
          currentData: {
            description: channelForm.description,
            province: channelForm.province,
            city: channelForm.city,
            category: channelForm.category,
            frequency: channelForm.frequency,
            alias: channelForm.alias,
            logo: channelForm.logo
          }
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const enriched = data.data;
        const newForm = { ...channelForm };
        if (enriched.logo && !newForm.logo) newForm.logo = enriched.logo;
        if (enriched.description && !newForm.description) newForm.description = enriched.description;
        if (enriched.province && !newForm.province) newForm.province = enriched.province;
        if (enriched.city && !newForm.city) newForm.city = enriched.city;
        if (enriched.category && !newForm.category) newForm.category = enriched.category;
        if (enriched.qingtingId && !newForm.qingtingId) newForm.qingtingId = enriched.qingtingId;
        if (enriched.radioCnId && !newForm.radioCnId) newForm.radioCnId = enriched.radioCnId;
        if (enriched.ximalayaId && !newForm.ximalayaId) newForm.ximalayaId = enriched.ximalayaId;
        if (enriched.cnrId && !newForm.cnrId) newForm.cnrId = enriched.cnrId;
        
        if (enriched.suggestedCategories && Array.isArray(enriched.suggestedCategories)) {
          setAiCategorySuggestions(enriched.suggestedCategories);
          const currentNewGroups = newForm.newGroupsString.split(/[,，、/|\\ \t]+/).map(s => s.trim()).filter(Boolean);
          enriched.suggestedCategories.forEach((cat: string) => {
            const matchedTag = tags.find(t => t.name === cat);
            if (matchedTag && !newForm.groupIds.includes(matchedTag.id)) {
              newForm.groupIds.push(matchedTag.id);
            } else if (!matchedTag && !currentNewGroups.includes(cat)) {
              currentNewGroups.push(cat);
            }
          });
          newForm.newGroupsString = currentNewGroups.join(", ");
        } else if (enriched.category) {
          const currentNewGroups = newForm.newGroupsString.split(/[,，、/|\\ \t]+/).map(s => s.trim()).filter(Boolean);
          const aiCats = enriched.category.split(/[,，、/|\\ \t]+/).map((s: string) => s.trim()).filter(Boolean);
          aiCats.forEach((cat: string) => {
            const matchedTag = tags.find(t => t.name === cat);
            if (matchedTag && !newForm.groupIds.includes(matchedTag.id)) {
              newForm.groupIds.push(matchedTag.id);
            } else if (!matchedTag && !currentNewGroups.includes(cat)) {
              currentNewGroups.push(cat);
            }
          });
          newForm.newGroupsString = currentNewGroups.join(", ");
        }

        if (enriched.frequency && !newForm.frequency) newForm.frequency = enriched.frequency;
        
        if (enriched.logoCandidates && Array.isArray(enriched.logoCandidates) && enriched.logoCandidates.length > 0) {
          setAiLogoCandidates(enriched.logoCandidates.map((u: string, idx: number) => ({
            url: u,
            title: `${enriched.name || channelForm.name} 候选 ${idx + 1}`,
            source: idx === 0 ? "AI/知识库首选" : "在线候选源"
          })));
        }

        if (enriched.alias && Array.isArray(enriched.alias) && enriched.alias.length > 0) {
          const currentAliases = newForm.alias.split(',').map(s => s.trim()).filter(s => s);
          enriched.alias.forEach((a: string) => {
            if (!currentAliases.includes(a)) {
              currentAliases.push(a);
            }
          });
          newForm.alias = currentAliases.join(", ");
        }

        setChannelForm(newForm);
        showFeedback("success", `AI 智能补全成功 (${enriched.source || '智能推导'})`);
      } else {
        showFeedback("error", data.error || "AI 补全失败");
      }
    } catch (err: any) {
      showFeedback("error", err.message || "请求 AI 失败");
    } finally {
      setIsAiEnriching(false);
    }
  };

  const [isQtfmMatching, setIsQtfmMatching] = useState(false);

  const handleMatchQtfmId = async () => {
    if (!channelForm.name.trim()) {
      showFeedback("error", "请先输入频道电台名称");
      return;
    }
    setIsQtfmMatching(true);
    try {
      const res = await fetch(`/api/epg/match-qtfm?name=${encodeURIComponent(channelForm.name.trim())}`);
      const data = await res.json();
      if (data.success && data.qtfm) {
        setChannelForm(prev => ({ ...prev, qingtingId: data.qtfm.id }));
        showFeedback("success", `已自动匹配蜻蜓FM电台: ${data.qtfm.name} (ID: ${data.qtfm.id})`);
      } else {
        showFeedback("error", `未在蜻蜓FM广播库中检索到 "${channelForm.name}" 的同名电台ID`);
      }
    } catch (err) {
      showFeedback("error", "匹配失败，请检查网络");
    } finally {
      setIsQtfmMatching(false);
    }
  };

  const runSearchLogo = async () => {
    if (!channelForm.name.trim()) {
      showFeedback("error", "请先填写频道名称");
      return;
    }
    setIsAiLogoSearching(true);

    const localCandidates = searchPresetLogos(channelForm.name, { limit: 12 }).map(m => ({
      url: m.logo,
      title: `${m.name} (${m.categoryLabel})`,
      source: "预置高清台标库"
    }));

    try {
      const res = await fetch("/api/channels/search-logos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: channelForm.name })
      });
      const data = await res.json();
      
      const combined: Array<{ url: string; title: string; source: string }> = [];
      const seenUrls = new Set<string>();

      if (res.ok && data.success && Array.isArray(data.data)) {
        data.data.forEach((d: any) => {
          if (d && d.url && !seenUrls.has(d.url)) {
            seenUrls.add(d.url);
            combined.push(d);
          }
        });
      }

      // Add local preset candidates if not already present
      localCandidates.forEach(lc => {
        if (!seenUrls.has(lc.url)) {
          seenUrls.add(lc.url);
          combined.push(lc);
        }
      });

      if (combined.length > 0) {
        setAiLogoCandidates(combined);
        if (!channelForm.logo) {
          setChannelForm(prev => ({ ...prev, logo: combined[0].url }));
        }
        showFeedback("success", `已检索到 ${combined.length} 个台标候选`);
      } else {
        showFeedback("info", "未检索到匹配的独立Logo，可点击「预置台标库」浏览选择或手动填入直链");
      }
    } catch (err: any) {
      if (localCandidates.length > 0) {
        setAiLogoCandidates(localCandidates);
        if (!channelForm.logo) {
          setChannelForm(prev => ({ ...prev, logo: localCandidates[0].url }));
        }
        showFeedback("success", `已从内置预置库检索到 ${localCandidates.length} 个台标候选`);
      } else {
        showFeedback("error", err.message || "检索Logo网络异常");
      }
    } finally {
      setIsAiLogoSearching(false);
    }
  };

  const runAiCategory = async () => {
    if (!channelForm.name.trim()) {
      showFeedback("error", "请先填写频道名称");
      return;
    }
    setIsAiCategorySearching(true);
    try {
      const res = await fetch("/api/channels/ai-category", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: channelForm.name })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const { category, suggestedCategories } = data.data;
        setAiCategorySuggestions(suggestedCategories || [category]);
        const newForm = { ...channelForm };
        if (category) newForm.category = category;
        (suggestedCategories || [category]).forEach((cat: string) => {
          const matchedTag = tags.find(t => t.name === cat);
          if (matchedTag && !newForm.groupIds.includes(matchedTag.id)) {
            newForm.groupIds.push(matchedTag.id);
          }
        });
        setChannelForm(newForm);
        showFeedback("success", `智能识别电台分类: ${category}`);
      } else {
        showFeedback("error", data.error || "分类识别失败");
      }
    } catch (err: any) {
      showFeedback("error", err.message || "分类识别失败");
    } finally {
      setIsAiCategorySearching(false);
    }
  };

  const handleBatchAiEnrich = async (fields: string[] = ["logo", "category", "description"]) => {
    if (selectedChannelIds.length === 0) return;
    setBatchAiLoading(true);
    try {
      const res = await fetch("/api/channels/batch-ai-enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelIds: selectedChannelIds, fields })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showFeedback("success", data.message || "批量补全成功");
        setIsBatchAiModalOpen(false);
        fetchData();
      } else {
        showFeedback("error", data.error || "批量补全失败");
      }
    } catch (err: any) {
      showFeedback("error", err.message || "批量请求异常");
    } finally {
      setBatchAiLoading(false);
    }
  };

  // AI Smart Correction Recommended Generator
  const runAiRecommend = async (channelId: string, channelName: string) => {
    setAiRecommendLoading(true);
    setAiRecommendError("");
    setAiRecommends([]);
    try {
      const res = await fetch("/api/epg/ai-recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelId, channelName })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAiRecommends(data.recommendations || []);
        if (!data.recommendations || data.recommendations.length === 0) {
          setAiRecommendError("AI 未返回推荐结果。");
        }
      } else {
        setAiRecommendError(data.error || "获取 AI 推荐失败");
      }
    } catch (err) {
      setAiRecommendError("网络连接错误或尚未配置 Gemini API Key");
    } finally {
      setAiRecommendLoading(false);
    }
  };

  // Safe Client-side Downloader to bypass __cookie_check.html in preview environments
  const downloadApiFile = async (endpoint: string, filename: string, e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    try {
      showFeedback("info", `准备下载 ${filename}...`);
      const password = localStorage.getItem("radio_admin_password") || "";
      const headers: Record<string, string> = {};
      if (password) {
        headers["x-admin-password"] = password;
      }
      const res = await fetch(endpoint, { headers });
      if (!res.ok) {
        throw new Error(`连接失败 (HTTP ${res.status})`);
      }
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
      showFeedback("success", `文件 ${filename} 下载启动成功`);
    } catch (err: any) {
      console.error("[DOWNLOAD API FILE ERROR]", err);
      showFeedback("error", `下载文件失败: ${err.message || err}`);
    }
  };

  // Filtered Channels selection
  const getUniqueCategories = () => {
    return ["all", ...tags.map(g => g.name)];
  };

  const filteredChannels = useMemo(() => {
    let list = channels.filter(c => {
      const channelTags = c.tagIds || c.groupIds || [];
      const groupNames = channelTags.map(gId => tags.find(g => g.id === gId)?.name || "").filter(Boolean);
      const cleanQuery = searchQuery.toLowerCase().replace(/[-_.\s]+/g, "");
      const matchesSearch = !cleanQuery ||
                            c.name.toLowerCase().replace(/[-_.\s]+/g, "").includes(cleanQuery) ||
                            c.alias.some(a => a.toLowerCase().replace(/[-_.\s]+/g, "").includes(cleanQuery)) ||
                            (c.province && c.province.toLowerCase().replace(/[-_.\s]+/g, "").includes(cleanQuery)) ||
                            (c.city && c.city.toLowerCase().replace(/[-_.\s]+/g, "").includes(cleanQuery)) ||
                            [c.qingtingId, c.radioCnId, c.ximalayaId, c.cnrId]
                              .some(id => id && String(id).toLowerCase().replace(/[-_.\s]+/g, "").includes(cleanQuery)) ||
                            groupNames.some(gn => gn.toLowerCase().replace(/[-_.\s]+/g, "").includes(cleanQuery));
      
      const matchesCategory = selectedCategory === "all" || channelTags.some(gId => {
        const g = tags.find(gl => gl.id === gId);
        return g && g.name === selectedCategory;
      });

      const matchesProvince = selectedProvinceFilter === "all" ||
                            (selectedProvinceFilter === "has_province" && !!(c.province || c.city)) ||
                            (selectedProvinceFilter === "no_province" && !(c.province || c.city)) ||
                            (c.province === selectedProvinceFilter);

      const matchesStatus = channelStatusFilter === "all" ||
                            (channelStatusFilter === "active" && !c.disabled) ||
                            (channelStatusFilter === "disabled" && !!c.disabled);

      return matchesSearch && matchesCategory && matchesStatus && matchesProvince;
    });

    if (channelSortBy === "name_asc") {
      list.sort((a, b) => a.name.localeCompare(b.name, "zh-CN", { numeric: true, sensitivity: "base" }));
    } else if (channelSortBy === "name_desc") {
      list.sort((a, b) => b.name.localeCompare(a.name, "zh-CN", { numeric: true, sensitivity: "base" }));
    } else if (channelSortBy === "sources_active_desc") {
      list.sort((a, b) => {
        const aActive = (a.sources || []).filter(s => s.status === "active").length;
        const bActive = (b.sources || []).filter(s => s.status === "active").length;
        if (bActive !== aActive) return bActive - aActive;
        return (b.sources?.length || 0) - (a.sources?.length || 0);
      });
    } else if (channelSortBy === "sources_active_asc") {
      list.sort((a, b) => {
        const aActive = (a.sources || []).filter(s => s.status === "active").length;
        const bActive = (b.sources || []).filter(s => s.status === "active").length;
        if (aActive !== bActive) return aActive - bActive;
        return (a.sources?.length || 0) - (b.sources?.length || 0);
      });
    } else if (channelSortBy === "sources_total_desc") {
      list.sort((a, b) => (b.sources?.length || 0) - (a.sources?.length || 0));
    } else if (channelSortBy === "sources_total_asc") {
      list.sort((a, b) => (a.sources?.length || 0) - (b.sources?.length || 0));
    }

    return list;
  }, [channels, searchQuery, selectedCategory, selectedProvinceFilter, channelStatusFilter, channelSortBy, tags]);

  // 滚动复位令牌：筛选/排序变化时让列表回到顶部（虚拟滚动逻辑已抽离至 ChannelList 组件）
  const channelListResetToken = `${searchQuery}|${selectedCategory}|${channelStatusFilter}|${channelSortBy}`;

  const getExportQueries = () => {
    const parts = [];
    
    
    if (exportParams.status) parts.push(`status=${encodeURIComponent(exportParams.status)}`);
    if (exportParams.limit) parts.push(`limit=${encodeURIComponent(exportParams.limit)}`);
    return parts.length > 0 ? "?" + parts.join("&") : "";
  };

  const getFullHostUrl = () => {
    // Falls back to current window location if URL is relative
    return `${window.location.protocol}//${window.location.host}`;
  };

  const copyTextToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    showFeedback("success", "复制接口成功！已写入剪贴板。");
  };

  if (authChecking) {
    return (
      <div className="w-full min-h-screen bg-slate-900 flex flex-col items-center justify-center text-slate-100 font-sans" id="auth_checking_container">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-500 mb-4" />
        <p className="text-sm font-semibold text-slate-400">正在安全初始化并校验管理会话...</p>
      </div>
    );
  }

  if (isAuthRequired && !isAuthenticated) {
    return (
      <div className="w-full min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 font-sans text-slate-100" id="lock_screen_container">
        <div className="max-w-md w-full bg-slate-900/60 rounded-3xl p-8 border border-slate-800 shadow-2xl flex flex-col items-center space-y-6 backdrop-blur-md">
          
          {/* Logo Shield Icon */}
          <div className="w-16 h-16 bg-indigo-500/10 border border-indigo-500/20 rounded-2xl flex items-center justify-center text-indigo-400 shadow-xl shadow-indigo-500/5 animate-pulse">
            <Shield className="w-8 h-8" />
          </div>
          
          <div className="text-center space-y-2">
            <h1 className="text-xl font-extrabold text-white tracking-tight">管理会话已加锁</h1>
            <p className="text-xs text-slate-400 max-w-sm leading-relaxed mx-auto">
              正在保护您的 电台 电台直播主板系统目录。请输入校验密码以确认您的管理身份。
            </p>
          </div>
          
          <form onSubmit={handleLogin} className="w-full space-y-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-500 block uppercase tracking-wider">管理密码 (Password)</label>
              <input
                type="password"
                required
                value={adminPasswordInput}
                onChange={(e) => setAdminPasswordInput(e.target.value)}
                placeholder="请输入已设置的管理密码"
                className="w-full p-3.5 bg-slate-950 border border-slate-800 rounded-2xl text-slate-200 text-sm focus:outline-none focus:border-indigo-500 transition font-mono placeholder:text-slate-700"
              />
            </div>

            {authError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/25 text-rose-400 text-xs font-semibold rounded-xl text-center">
                ⚠️ {authError}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs rounded-2xl transition shadow-lg shadow-indigo-600/20 cursor-pointer text-center block uppercase tracking-wider"
            >
              解锁安全终端
            </button>
          </form>
          
          <div className="text-[10px] text-slate-600 font-mono text-center">
            Radio Stream Node Control Panel • Secured
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-slate-50 flex overflow-hidden font-sans text-slate-800" id="app_frame">
      {/* Dynamic Slide-in Status / Info Feedback Banner */}
      {feedbackMsg && (
        <div 
          className={`fixed top-4 right-4 z-50 p-4 rounded-xl shadow-lg border flex items-center gap-3 animate-slide-in max-w-sm transition-all duration-300 ${
            feedbackMsg.type === "success" 
            ? "bg-emerald-50 border-emerald-100 text-emerald-800" 
            : feedbackMsg.type === "error" 
            ? "bg-rose-50 border-rose-100 text-rose-800" 
            : "bg-blue-50 border-blue-100 text-blue-800"
          }`}
          id="toast_message"
        >
          {feedbackMsg.type === "success" ? <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0" /> : 
           feedbackMsg.type === "error" ? <XCircle className="w-5 h-5 text-rose-600 flex-shrink-0" /> : 
           <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0" />}
          <p className="text-xs font-semibold">{feedbackMsg.text}</p>
        </div>
      )}

      {/* 导入进度浮层：避免大数据导入时误以为卡死 */}
      {importProgress && (
        <div className="fixed bottom-6 right-6 z-[60] w-[320px] bg-white rounded-2xl border border-slate-200 shadow-2xl p-4 animate-slide-in" id="import_progress_card">
          <div className="flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-indigo-600 animate-spin flex-shrink-0" />
            <p className="text-xs font-bold text-slate-800 truncate" title={importProgress.filename}>{importProgress.filename}</p>
          </div>
          <p className="text-[10px] text-slate-500 mt-1.5">
            {importProgress.phase === "parsing" ? "正在解析文件…" :
             importProgress.phase === "importing" ? "正在写入频道与线路…" :
             importProgress.phase === "finalizing" ? "正在保存数据库…" :
             importProgress.phase === "error" ? "导入失败" : "整理数据…"}
            <span className="ml-1 text-slate-400">· 已用时 {importProgress.elapsed}s</span>
          </p>
          <div className="h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
            <div className="h-full bg-indigo-600 rounded-full transition-all duration-300" style={{ width: `${importProgress.percent}%` }} />
          </div>
          <div className="flex justify-between items-center mt-1.5 text-[10px] font-mono text-slate-400">
            <span>{importProgress.processed}/{importProgress.total || "?"} 行</span>
            <span className="text-indigo-600 font-bold">{importProgress.percent}%</span>
          </div>
          {(importProgress.channels > 0 || importProgress.sources > 0) && (
            <p className="text-[10px] text-slate-500 mt-1 truncate">已新增频道 {importProgress.channels} · 新增线路 {importProgress.sources}</p>
          )}
        </div>
      )}

      {/* Mobile Overlay */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 z-30 bg-slate-900/60 backdrop-blur-md md:hidden transition-opacity"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}
      {/* Primary Sidebar - Styled around Clean Minimalism pattern */}
      <aside className={`fixed inset-y-0 left-0 z-40 transform ${isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"} md:relative md:translate-x-0 transition-transform duration-300 ease-in-out w-72 md:w-64 bg-white border-r border-slate-200 flex flex-col flex-shrink-0 shadow-xl md:shadow-none pt-safe pb-safe`} id="premium_sidebar">
        {/* Brand Header */}
        <div className="p-5 md:p-6 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center text-white shadow-sm shadow-blue-500/20">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-base text-slate-900 tracking-tight block">Radio Stream</span>
              <span className="text-[10px] text-slate-400 font-medium">直播与源管理终端</span>
            </div>
          </div>
          <button 
            className="md:hidden p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors active:scale-90 shrink-0"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-label="关闭侧边栏"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Unified Nav Menu */}
        <div className="flex-1 p-4 space-y-1.5 overflow-y-auto smooth-scroll">
          <button 
            onClick={() => { setActiveTab("dashboard"); setIsMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl transition text-xs font-semibold active:scale-[0.98] ${
              activeTab === "dashboard" 
              ? "bg-blue-50/75 text-blue-700 font-bold" 
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
            }`}
            id="nav_dashboard"
          >
            <Activity className="w-4 h-4" />
            系统数据总览概览
          </button>

          <button 
            onClick={() => { setActiveTab("channels"); setIsMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl transition text-xs font-semibold active:scale-[0.98] ${
              activeTab === "channels" 
              ? "bg-blue-50/75 text-blue-700 font-bold" 
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
            }`}
            id="nav_channels"
          >
            <Radio className="w-4 h-4" />
            频道与全局源管理
          </button>

          <button 
            onClick={() => { setActiveTab("sync"); setIsMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl transition text-xs font-semibold active:scale-[0.98] ${
              activeTab === "sync" 
              ? "bg-blue-50/75 text-blue-700 font-bold" 
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
            }`}
            id="nav_sync"
          >
            <RefreshCw className="w-4 h-4" />
            网络订阅同步配置
          </button>

          <button 
            onClick={() => { setActiveTab("export"); setIsMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl transition text-xs font-semibold active:scale-[0.98] ${
              activeTab === "export" 
              ? "bg-blue-50/75 text-blue-700 font-bold" 
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
            }`}
            id="nav_export"
          >
            <Download className="w-4 h-4" />
            播放器接口导出
          </button>

          <button 
            onClick={() => { setActiveTab("epg"); setIsMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl transition text-xs font-semibold active:scale-[0.98] ${
              activeTab === "epg" 
              ? "bg-blue-50/75 text-blue-700 font-bold" 
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
            }`}
            id="nav_epg"
          >
            <Calendar className="w-4 h-4" />
            节目单 EPG 管理
          </button>
          
          <button 
            onClick={() => { setActiveTab("cron"); setIsMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl transition text-xs font-semibold active:scale-[0.98] ${
              activeTab === "cron" 
              ? "bg-blue-50/75 text-blue-700 font-bold" 
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
            }`}
            id="nav_cron"
          >
            <Clock className="w-4 h-4" />
            定时任务与自动化
          </button>


          <button 
            onClick={() => { setActiveTab("backup"); setIsMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl transition text-xs font-semibold active:scale-[0.98] ${
              activeTab === "backup" 
              ? "bg-blue-50/75 text-blue-700 font-bold" 
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
            }`}
            id="nav_backup"
          >
            <Database className="w-4 h-4" />
            系统备份与恢复管理
          </button>

          <button 
            onClick={() => {
              setPasswordForm({ oldPassword: "", newPassword: "", confirmPassword: "" });
              setIsSettingPasswordModalOpen(true);
            }}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition text-xs text-left font-semibold active:scale-[0.98] ${
              isAuthRequired 
              ? "bg-indigo-50/40 text-indigo-700 hover:bg-indigo-50 border border-indigo-100" 
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
            }`}
            id="nav_security"
            type="button"
          >
            <span className="flex items-center gap-3.5">
              <Shield className="w-4 h-4" />
              安全密码保护
            </span>
            <span className={`text-[10px] scale-90 px-1.5 py-0.5 rounded font-black ${isAuthRequired ? "bg-indigo-100 text-indigo-800" : "bg-slate-100 text-slate-500"}`}>
              {isAuthRequired ? "启用" : "未设"}
            </span>
          </button>

          {/* Quick Stats sidebar banner */}
          <div className="pt-6 border-t border-slate-100 mt-6 px-1">
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">系统健康率</span>
            <div className="mt-2.5 bg-slate-50 rounded-xl p-3 border border-slate-100/50">
              <div className="flex justify-between items-center text-[11px] mb-1 font-semibold text-slate-500">
                <span>总共 {channels.length} 频道</span>
                <span className="text-emerald-600 font-bold">
                  {channels.length ? Math.round((channels.filter(c => c.sources.some(s => s.status === "active")).length / channels.length) * 100) : 0}% 良好率
                </span>
              </div>
              <div className="w-full bg-slate-200/60 h-1.5 rounded-full overflow-hidden">
                <div 
                  className="bg-emerald-500 h-full rounded-full transition-all duration-300" 
                  style={{ width: `${channels.length ? (channels.filter(c => c.sources.some(s => s.status === "active")).length / channels.length) * 100 : 0}%` }}
                />
              </div>
            </div>
          </div>
        </div>

      </aside>

      {/* Main Content Pane */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden min-w-0">
        {/* Top Header - Structured according to Clean Minimalism Design mockup */}
        <header className="h-14 md:h-16 bg-white border-b border-slate-200 px-3.5 md:px-8 flex items-center justify-between flex-shrink-0 pt-safe" id="top_header">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              className="md:hidden p-2 text-slate-500 hover:bg-slate-100 rounded-xl transition-colors active:scale-95 shrink-0"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="打开侧边栏菜单"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-xs sm:text-sm md:text-base font-bold text-slate-800 truncate">
              {activeTab === "dashboard" && "数据概览 (Overview)"}
              {activeTab === "channels" && "频道列表与线路维护中心"}
              {activeTab === "sync" && "M3U / TXT 网络同步订阅与文件导入"}
              {activeTab === "export" && "播放接口配置生成工具"}
              {activeTab === "epg" && "EPG XML 节目单同步与合并"}
              {activeTab === "backup" && "数据备份与恢复"}
              {activeTab === "cron" && "自动化定时任务"}
            </h1>
          </div>
          
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            {/* Realtime test action banner */}
            {testingStatus.status === "running" ? (
              <div className="flex items-center gap-2 text-[11px] sm:text-xs text-amber-600 bg-amber-50/85 px-2.5 sm:px-3.5 py-1 sm:py-1.5 border border-amber-100 rounded-full font-bold">
                <span className="w-2 h-2 bg-amber-500 rounded-full animate-ping shrink-0"></span>
                <span className="hidden sm:inline">正在高并发检测:</span>
                <span>{testingStatus.checked}/{testingStatus.total}</span>
                <button 
                  onClick={cancelTest}
                  className="bg-rose-100 hover:bg-rose-200 text-rose-700 text-[10px] font-bold px-2 py-0.5 rounded-full transition active:scale-95"
                >
                  取消
                </button>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 bg-slate-100/75 px-3 py-1.5 rounded-full font-semibold">
                <span className="w-2 h-2 bg-emerald-500 rounded-full"></span>
                自动同步: 1分
              </div>
            )}

            <button 
              id="top_pulse_speed_btn"
              disabled={testingStatus.status === "running"}
              onClick={triggerConcurrentBulkTest}
              className={`text-slate-50 px-3 sm:px-4 py-2 rounded-xl text-xs font-bold border border-transparent shadow shadow-blue-500/10 transition leading-none flex items-center active:scale-95 ${
                testingStatus.status === "running"
                ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                : "bg-blue-600 hover:bg-blue-700 cursor-pointer"
              }`}
            >
              <Activity className="w-3.5 h-3.5 mr-1" />
              <span className="hidden sm:inline">一键并发</span>测速
            </button>
          </div>
        </header>

        {/* Dynamic Content Outlet with custom vertical scrolling limits */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 md:p-8 pb-28 md:pb-8 smooth-scroll" id="content_canvas_outer">
          
          {/* VIEW: DASHBOARD */}
          {activeTab === "dashboard" && (
            <DashboardView 
              channels={channels}
              syncConfigs={syncConfigs}
              onNavigate={(view) => setActiveTab(view)}
              onTriggerTest={triggerConcurrentBulkTest}
              testingStatus={testingStatus.status}
            />
          )}

          {/* VIEW: CHANNELS & SOURCE EDITOR */}
          {activeTab === "channels" && (
            <div className="space-y-6 animate-fade-in" id="tab_channels_view">
              
              {/* Inner sub-tab selection */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
                <button
                  onClick={() => setChannelSubTab("channels")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 ${
                    channelSubTab === "channels"
                    ? "bg-slate-800 text-white shadow-md shadow-slate-900/10"
                    : "bg-white text-slate-500 hover:text-slate-800 hover:bg-slate-50 border border-slate-200"
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" />
                  频道与线路维护
                </button>
                <button
                  onClick={() => setChannelSubTab("tags")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 ${
                    channelSubTab === "tags"
                    ? "bg-slate-800 text-white shadow-md shadow-slate-900/10"
                    : "bg-white text-slate-500 hover:text-slate-800 hover:bg-slate-50 border border-slate-200"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  标签管理 (多对多)
                </button>
                <button
                  onClick={() => setChannelSubTab("sources")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 ${
                    channelSubTab === "sources"
                    ? "bg-slate-800 text-white shadow-md shadow-slate-900/10"
                    : "bg-white text-slate-500 hover:text-slate-800 hover:bg-slate-50 border border-slate-200"
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  全局线路与批量管理
                </button>
              </div>

              {channelSubTab === "tags" && (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6 animate-fade-in" id="groups_manager_container">
                  {/* Top: Province Intelligence & Batch Tools Card */}
                  <div className="p-4 bg-gradient-to-br from-teal-50/70 via-indigo-50/40 to-slate-50 border border-teal-200/60 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="p-1.5 bg-teal-600 text-white rounded-xl shadow-xs">
                          <MapPin className="w-4 h-4" />
                        </span>
                        <h3 className="font-bold text-slate-800 text-sm">省市台智能打标引擎 & 标签库工具箱</h3>
                      </div>
                      <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                        支持批量分析全国各省市广播电台，基于台名与城市地名对照字典自动打标；一键初始化全国 34 个省级行政区标准标签；一键清理零关联的无效空标签。
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full md:w-auto shrink-0">
                      <button
                        onClick={() => openBatchProvinceTagModal()}
                        className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl shadow-md shadow-teal-600/10 transition cursor-pointer flex items-center gap-1.5"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        批量分析省市打标
                      </button>
                      <button
                        onClick={handleInitProvinces}
                        disabled={isInitializingProvinces}
                        className="px-3 py-2 bg-white hover:bg-slate-50 border border-slate-250 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50 shadow-2xs"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 text-indigo-600 ${isInitializingProvinces ? "animate-spin" : ""}`} />
                        {isInitializingProvinces ? "正在初始化..." : "初始化34省标签"}
                      </button>
                      <button
                        onClick={handleCleanupUnusedTags}
                        disabled={isCleaningUnusedTags}
                        className="px-3 py-2 bg-white hover:bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold rounded-xl transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50 shadow-2xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {isCleaningUnusedTags ? "正在清理..." : "清理空标签"}
                      </button>
                    </div>
                  </div>

                  {/* Create New Tag Box */}
                  <div className="max-w-xl space-y-3">
                    <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                      <Plus className="w-3.5 h-3.5 text-indigo-600" />
                      新建实体标签
                    </h4>
                    <form 
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const target = e.currentTarget;
                        const formData = new FormData(target);
                        const name = (formData.get("name") as string || "").trim();
                        if (!name) return;
                        
                        try {
                          const res = await fetch("/api/tags", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ name })
                          });
                          if (res.ok) {
                            showFeedback("success", `标签 [${name}] 创建成功！`);
                            target.reset();
                            fetchData();
                          } else {
                            const err = await res.json();
                            showFeedback("error", err.error || "创建标签失败");
                          }
                        } catch (err) {
                          showFeedback("error", "网络连接异常");
                        }
                      }}
                      className="flex flex-col sm:flex-row gap-2.5 pt-1"
                    >
                      <input 
                        type="text" 
                        name="name" 
                        required 
                        placeholder="输入新标签名称, 如: 浙江, 交通广播, 4K高清"
                        className="flex-1 text-xs p-2.5 border border-slate-200 rounded-xl bg-slate-50 focus:outline-none focus:border-indigo-500 font-bold"
                      />
                      <button 
                        type="submit"
                        className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer shrink-0"
                      >
                        创建标签
                      </button>
                    </form>

                    {/* Quick suggestion tags */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                      <span className="text-[10px] text-slate-400 font-medium">常用快捷推荐:</span>
                      {["北京", "上海", "广东", "浙江", "江苏", "山东", "交通广播", "音乐之声", "综合广播"].map(quickName => {
                        const exists = tags.some(t => t.name === quickName);
                        return (
                          <button
                            key={quickName}
                            type="button"
                            onClick={async () => {
                              if (exists) {
                                setTagSearchKeyword(quickName);
                                return;
                              }
                              try {
                                const res = await fetch("/api/tags", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ name: quickName })
                                });
                                if (res.ok) {
                                  showFeedback("success", `标签 [${quickName}] 创建成功！`);
                                  fetchData();
                                }
                              } catch (_) {}
                            }}
                            className={`text-[10px] px-2 py-0.5 rounded-lg border font-semibold transition cursor-pointer ${
                              exists 
                                ? "bg-slate-100 text-slate-600 border-slate-250 hover:bg-slate-200" 
                                : "bg-indigo-50/70 text-indigo-700 border-indigo-200/70 hover:bg-indigo-100"
                            }`}
                            title={exists ? "已存在，点击在列表中定位" : "点击快速创建"}
                          >
                            {exists ? `✓ ${quickName}` : `+ ${quickName}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Search and Tag Type Filters */}
                  <div className="border-t border-slate-100 pt-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-slate-800 text-xs">已存在的实体直播标签目录 ({tags.length} 个)</h4>
                        {tagSearchKeyword && (
                          <span className="text-[11px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                            搜索匹配
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Search input */}
                        <div className="relative min-w-[180px]">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={tagSearchKeyword}
                            onChange={(e) => setTagSearchKeyword(e.target.value)}
                            placeholder="搜索标签名称..."
                            className="pl-8 pr-7 py-1.5 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white w-full focus:outline-none focus:border-indigo-500 font-medium"
                          />
                          {tagSearchKeyword && (
                            <button
                              onClick={() => setTagSearchKeyword("")}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                            >
                              ✕
                            </button>
                          )}
                        </div>

                        {/* Tag Category Filter Chips */}
                        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl border border-slate-200/70">
                          <button
                            onClick={() => setTagTypeFilter("all")}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                              tagTypeFilter === "all" ? "bg-white text-slate-800 shadow-2xs" : "text-slate-500 hover:text-slate-800"
                            }`}
                          >
                            全部 ({tags.length})
                          </button>
                          <button
                            onClick={() => setTagTypeFilter("province")}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                              tagTypeFilter === "province" ? "bg-teal-600 text-white shadow-2xs" : "text-slate-500 hover:text-teal-700"
                            }`}
                          >
                            省名 ({tags.filter(t => ALL_STANDARD_PROVINCES.includes(t.name)).length})
                          </button>
                          <button
                            onClick={() => setTagTypeFilter("custom")}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                              tagTypeFilter === "custom" ? "bg-indigo-600 text-white shadow-2xs" : "text-slate-500 hover:text-indigo-700"
                            }`}
                          >
                            常规 ({tags.filter(t => !ALL_STANDARD_PROVINCES.includes(t.name)).length})
                          </button>
                          <button
                            onClick={() => setTagTypeFilter("empty")}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                              tagTypeFilter === "empty" ? "bg-rose-600 text-white shadow-2xs" : "text-slate-500 hover:text-rose-700"
                            }`}
                          >
                            空标签 ({tags.filter(t => channels.filter(c => (c.tagIds || c.groupIds || []).includes(t.id)).length === 0).length})
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Tag Cards Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" id="groups_cards_grid">
                      {tags
                        .filter(g => {
                          if (tagSearchKeyword.trim() && !g.name.toLowerCase().includes(tagSearchKeyword.toLowerCase().trim())) {
                            return false;
                          }
                          const isProv = ALL_STANDARD_PROVINCES.includes(g.name);
                          const count = channels.filter(c => (c.tagIds || c.groupIds || []).includes(g.id)).length;
                          if (tagTypeFilter === "province" && !isProv) return false;
                          if (tagTypeFilter === "custom" && isProv) return false;
                          if (tagTypeFilter === "empty" && count > 0) return false;
                          return true;
                        })
                        .map((g) => {
                          const countChannels = channels.filter(c => (c.tagIds || c.groupIds || []).includes(g.id)).length;
                          const isProv = ALL_STANDARD_PROVINCES.includes(g.name);
                          return (
                            <div key={g.id} className="p-4 border border-slate-200 rounded-2xl bg-slate-50/50 flex items-center justify-between hover:border-slate-350 transition gap-3" id={`group_item_${g.id}`}>
                              <div className="space-y-1.5 pr-2 flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <input 
                                    type="text"
                                    defaultValue={g.name}
                                    onBlur={async (e) => {
                                      const val = e.target.value.trim();
                                      if (!val || val === g.name) return;
                                      try {
                                        const res = await fetch(`/api/tags/${g.id}`, {
                                          method: "PUT",
                                          headers: { "Content-Type": "application/json" },
                                          body: JSON.stringify({ name: val })
                                        });
                                        if (res.ok) {
                                          showFeedback("success", "标签改名成功！");
                                          fetchData();
                                        } else {
                                          e.target.value = g.name;
                                          showFeedback("error", "改名失败");
                                        }
                                      } catch (err) {
                                        e.target.value = g.name;
                                        showFeedback("error", "网络故障");
                                      }
                                    }}
                                    className="font-bold text-slate-800 text-xs bg-transparent border-b border-transparent focus:border-indigo-500 focus:outline-none hover:bg-slate-200/45 p-0.5 rounded transition w-full font-semibold truncate"
                                  />
                                  {isProv && (
                                    <span className="text-[9px] font-bold bg-teal-50 text-teal-700 border border-teal-200 px-1.5 py-0.2 rounded shrink-0">
                                      省份
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center justify-between text-[10px]">
                                  <p className="text-slate-400 font-medium">归属频道: <span className="font-mono text-slate-700 font-bold">{countChannels}</span> 个</p>
                                  {countChannels > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedCategory(g.name);
                                        setChannelSubTab("channels");
                                      }}
                                      className="text-indigo-600 hover:text-indigo-800 font-bold underline cursor-pointer"
                                    >
                                      查看频道 →
                                    </button>
                                  )}
                                </div>
                              </div>

                              <button
                                onClick={() => {
                                  if (g.id === "g_other" || g.name === "其它频道") {
                                    showFeedback("error", "系统保护的内置备用标签，无法被手动删除");
                                    return;
                                  }
                                  triggerConfirm(
                                    "删除标签",
                                    `确定要删除 [${g.name}] 标签吗？所属频道不会被删除，它们会自动脱离关联分组。`,
                                    async () => {
                                      try {
                                        const res = await fetch(`/api/tags/${g.id}`, { method: "DELETE" });
                                        if (res.ok) {
                                          showFeedback("success", "分组删除成功");
                                          fetchData();
                                        } else {
                                          showFeedback("error", "删除失败");
                                        }
                                      } catch (e) {
                                        showFeedback("error", "网络故障");
                                      }
                                    }
                                  );
                                }}
                                className="p-2 bg-white hover:bg-rose-50 border border-slate-250 text-slate-400 hover:text-rose-600 rounded-xl transition shadow-xs cursor-pointer shrink-0"
                                title="删除此标签"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </div>
              )}

              {channelSubTab === "channels" && (
                <div className="space-y-4 animate-fade-in" id="groups_inner_channels_pane">
                  {/* Search and Action Toolbar */}
                  <div className="flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center" id="channel_filter_panel">
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                      <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input 
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="搜索频道名称、分组标签、别名、频率..."
                          className="pl-9 pr-8 py-2 border border-slate-200 rounded-xl text-xs bg-white w-full focus:outline-none focus:border-indigo-500 shadow-2xs font-sans"
                        />
                        {searchQuery && (
                          <button
                            onClick={() => setSearchQuery("")}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full hover:bg-slate-100 text-xs font-bold"
                            title="清空搜索"
                          >
                            ✕
                          </button>
                        )}
                      </div>

                      {/* Status Filter Tabs (All / Active / Disabled) */}
                      <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/60 shrink-0">
                        <button
                          onClick={() => setChannelStatusFilter("all")}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            channelStatusFilter === "all"
                              ? "bg-white text-slate-800 shadow-xs"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          全部 ({channels.length})
                        </button>
                        <button
                          onClick={() => setChannelStatusFilter("active")}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                            channelStatusFilter === "active"
                              ? "bg-emerald-600 text-white shadow-xs"
                              : "text-slate-500 hover:text-emerald-700"
                          }`}
                        >
                          <Radio className="w-3 h-3" />
                          正常 ({channels.filter(c => !c.disabled).length})
                        </button>
                        <button
                          onClick={() => setChannelStatusFilter("disabled")}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                            channelStatusFilter === "disabled"
                              ? "bg-amber-600 text-white shadow-xs"
                              : "text-slate-500 hover:text-amber-700"
                          }`}
                          title="已停播频道（不再导出，仅归档记录）"
                        >
                          <PowerOff className="w-3 h-3" />
                          停播 ({channels.filter(c => c.disabled).length})
                        </button>
                      </div>

                      {searchQuery && (
                        <span className="text-[11px] text-slate-500 font-semibold shrink-0">
                          匹配 <span className="font-bold text-indigo-600">{filteredChannels.length}</span> 个
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button 
                        onClick={cleanupInvalidSources}
                        className="px-3 py-2 border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-bold rounded-xl transition cursor-pointer flex items-center shadow-2xs"
                      >
                        <Trash2 className="w-3.5 h-3.5 mr-1" />
                        清理失效源
                      </button>
                      <button 
                        onClick={openChannelCreate}
                        className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-xl shadow-md shadow-indigo-600/10 transition cursor-pointer flex items-center"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        添加新频道
                      </button>
                    </div>
                  </div>

                  {/* Multi-line Wrapping Category Tag Selector & Province Filter */}
                  <div className="bg-white border border-slate-200/90 rounded-2xl p-3 shadow-2xs space-y-2.5" id="category_pills_container">
                    <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                      <div className="flex items-center gap-3 flex-wrap">
                        <div className="flex items-center gap-1.5 font-bold text-slate-700">
                          <Filter className="w-3.5 h-3.5 text-indigo-500" />
                          <span>标签分类</span>
                          <span className="text-[10px] text-slate-400 font-normal">({tags.length} 个)</span>
                        </div>

                        {/* Province Selector Filter */}
                        <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200/80 px-2 py-0.5 rounded-xl">
                          <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
                          <span className="text-[11px] font-bold text-slate-600 shrink-0">省市台:</span>
                          <select
                            value={selectedProvinceFilter}
                            onChange={(e) => setSelectedProvinceFilter(e.target.value)}
                            className="text-[11px] font-bold bg-transparent border-none text-teal-800 focus:outline-none cursor-pointer py-0.5"
                          >
                            <option value="all">全部省市 (不限)</option>
                            <option value="has_province">📍 仅已标明省市台 ({channels.filter(c => c.province || c.city).length})</option>
                            <option value="no_province">⚪ 仅未标明省份 ({channels.filter(c => !c.province && !c.city).length})</option>
                            <optgroup label="—— 34 个省级行政区 ——">
                              {ALL_STANDARD_PROVINCES.map(p => {
                                const count = channels.filter(c => c.province === p).length;
                                if (count === 0) return null;
                                return <option key={p} value={p}>{p} ({count} 个)</option>;
                              })}
                            </optgroup>
                          </select>
                          {selectedProvinceFilter !== "all" && (
                            <button
                              onClick={() => setSelectedProvinceFilter("all")}
                              className="text-[10px] text-teal-600 hover:text-teal-800 font-bold bg-teal-50 hover:bg-teal-100 px-1.5 py-0.2 rounded transition cursor-pointer"
                            >
                              重置
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openBatchProvinceTagModal()}
                          className="px-2.5 py-1 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white text-[11px] font-bold rounded-xl shadow-xs transition cursor-pointer flex items-center gap-1 shrink-0"
                          title="批量自动分析电台所属省份并打上省名标签"
                        >
                          <Sparkles className="w-3 h-3" />
                          批量分析省市打标
                        </button>
                        {selectedCategory !== "all" && (
                          <button
                            onClick={() => setSelectedCategory("all")}
                            className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 rounded-lg transition cursor-pointer"
                          >
                            重置为全部
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5" id="category_pills">
                      {getUniqueCategories().map((cat) => {
                        const isSelected = selectedCategory === cat;
                        const matchCount = cat === "all" 
                          ? channels.length 
                          : channels.filter(c => {
                              const tagObj = tags.find(t => t.name === cat);
                              return tagObj ? (c.tagIds || c.groupIds || []).includes(tagObj.id) : false;
                            }).length;

                        return (
                          <button
                            key={cat}
                            onClick={() => setSelectedCategory(cat)}
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition flex items-center gap-1 cursor-pointer border ${
                              isSelected 
                                ? "bg-indigo-600 text-white border-indigo-600 shadow-xs" 
                                : "bg-slate-50/80 text-slate-600 hover:bg-slate-100 hover:text-slate-900 border-slate-200/70"
                            }`}
                          >
                            <span>{cat === "all" ? "全部频道" : cat}</span>
                            <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                              isSelected 
                                ? "bg-white/20 text-white" 
                                : "bg-slate-200/70 text-slate-500"
                            }`}>
                              {matchCount}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

              {/* Dynamic split row grids layout */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:h-[620px]" id="channels_editor_grid">
                
                {/* Left side list of channels */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 flex flex-col h-[520px] lg:h-full overflow-hidden" id="channels_list_card">
                  <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex flex-col gap-2.5">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          className="w-3.5 h-3.5 text-blue-600 border-slate-300 rounded focus:ring-blue-500 cursor-pointer"
                          checked={filteredChannels.length > 0 && filteredChannels.every(ch => selectedChannelIds.includes(ch.id))}
                          onChange={(e) => {
                            if (e.target.checked) {
                              const idsToSelect = filteredChannels.map(ch => ch.id);
                              setSelectedChannelIds(prev => Array.from(new Set([...prev, ...idsToSelect])));
                            } else {
                              const idsToDeselect = filteredChannels.map(ch => ch.id);
                              setSelectedChannelIds(prev => prev.filter(id => !idsToDeselect.includes(id)));
                            }
                          }}
                        />
                        <span className="text-xs font-bold text-slate-700">共匹配 {filteredChannels.length} 个频道</span>
                        {filteredChannels.length >= 20 && (
                          <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0" title="已激活虚拟滚动 (Virtualization)，流畅支持 10,000+ 频道">
                            <Zap className="w-2.5 h-2.5 fill-emerald-500 text-emerald-500" />
                            虚拟滚动模式
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400">点击任意项管理播放源</span>
                    </div>

                    {/* Channel List Sorting Toolbar */}
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100/80">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <ArrowUpDown className="w-3.5 h-3.5 text-indigo-500" />
                        <span className="font-semibold text-slate-600">排序:</span>
                        <select
                          value={channelSortBy}
                          onChange={(e) => setChannelSortBy(e.target.value as any)}
                          className="bg-white border border-slate-200 text-slate-700 text-[11px] font-bold py-1 px-2 rounded-lg focus:outline-none focus:border-indigo-500 cursor-pointer shadow-2xs hover:border-slate-300"
                        >
                          <option value="default">默认原序</option>
                          <option value="name_asc">按名称 升序 (A → Z / 拼音)</option>
                          <option value="name_desc">按名称 降序 (Z → A / 拼音)</option>
                          <option value="sources_active_desc">按可用源 多 → 少 (优先活跃)</option>
                          <option value="sources_active_asc">按可用源 少 → 多 (排查无源)</option>
                          <option value="sources_total_desc">按总源数 多 → 少</option>
                          <option value="sources_total_asc">按总源数 少 → 多</option>
                        </select>
                      </div>
                      {channelSortBy !== "default" && (
                        <button
                          onClick={() => setChannelSortBy("default")}
                          className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 transition cursor-pointer"
                          title="重置为默认排序"
                        >
                          重置排序
                        </button>
                      )}
                    </div>

                    {selectedChannelIds.length > 0 && (
                      <div className="flex items-center justify-between bg-blue-50/80 border border-blue-100 rounded-xl px-2.5 py-1.5 transition-all duration-200">
                        <span className="text-[10px] font-bold text-blue-700">已选 {selectedChannelIds.length} 个项目</span>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            onClick={() => setIsBatchAiModalOpen(true)}
                            className="bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg transition shadow-xs cursor-pointer flex items-center gap-1"
                          >
                            <Sparkles className="w-3 h-3" />
                            批量AI补全
                          </button>
                          <button
                            onClick={() => openBatchGroupModal()}
                            className="bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg transition shadow-xs cursor-pointer flex items-center gap-1"
                          >
                            <Layers className="w-3 h-3" />
                            批量标签
                          </button>
                          <button
                            onClick={() => openBatchProvinceTagModal(selectedChannelIds)}
                            className="bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg transition shadow-xs cursor-pointer flex items-center gap-1"
                            title="根据频道名称与台标归属，批量分析并打上所属省份标签"
                          >
                            <MapPin className="w-3 h-3" />
                            省市打标 ({selectedChannelIds.length})
                          </button>
                          <button
                            onClick={() => handleBatchSetDisabled(true)}
                            className="bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg transition shadow-xs cursor-pointer flex items-center gap-1"
                            title="批量标记所选频道为已停播（不再导出，仅归档记录）"
                          >
                            <PowerOff className="w-3 h-3" />
                            批量停播
                          </button>
                          <button
                            onClick={() => handleBatchSetDisabled(false)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg transition shadow-xs cursor-pointer flex items-center gap-1"
                            title="批量恢复所选频道播送（允许导出）"
                          >
                            <Radio className="w-3 h-3" />
                            批量恢复
                          </button>
                          {selectedCategory !== "all" && (
                            <button
                              onClick={handleBatchRemoveFromGroup}
                              className="bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg transition shadow-xs cursor-pointer flex items-center gap-1"
                            >
                              <XCircle className="w-3 h-3" />
                              移出标签
                            </button>
                          )}
                          <button
                            onClick={() => handleBatchDelete()}
                            className="bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg transition shadow-xs cursor-pointer flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" />
                            批量删除
                          </button>
                          {selectedChannelIds.length >= 2 && (
                            <button
                              onClick={handleBatchMerge}
                              className="bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg transition shadow-xs cursor-pointer flex items-center gap-1"
                            >
                              <GitMerge className="w-3 h-3" />
                              合并选中频道
                            </button>
                          )}
                          <button
                            onClick={() => setSelectedChannelIds([])}
                            className="bg-slate-200 hover:bg-slate-300 text-slate-600 text-[10px] font-bold px-2 py-1 rounded-lg transition cursor-pointer"
                          >
                            取消
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  
                  <ChannelList
                    channels={filteredChannels}
                    tags={tags}
                    selectedChannelId={selectedChannel?.id}
                    selectedChannelIds={selectedChannelIds}
                    resetToken={channelListResetToken}
                    onSelectChannel={(ch) => {
                      setSelectedChannel(ch);
                      setEpgGuide(null);
                      setSelectedSourceIds([]);
                    }}
                    onEditChannel={openChannelEdit}
                    onToggleDisabled={handleToggleChannelDisabled}
                    onDeleteChannel={handleDeleteChannel}
                    onToggleCheck={(id, checked) => setSelectedChannelIds(prev => checked ? [...prev, id] : prev.filter(x => x !== id))}
                    onZoomLogo={openEnlargedLogo}
                  />
                </div>

                {/* Right side playback playline items details view */}
                <div className="lg:col-span-7 space-y-4 h-full min-h-0" id="stream_lines_control_container">
                  {selectedChannel ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 h-full overflow-y-auto" id="line_manager_main">
                      
                      {/* Sub header for channel detail view */}
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-slate-100">
                        <div className="flex items-center gap-3">
                          <div 
                            className="relative group/headlogo flex-shrink-0 cursor-zoom-in"
                            title="点击放大查看高清台标"
                            onClick={() => {
                              openEnlargedLogo({
                                url: selectedChannel.logo || DEFAULT_FALLBACK_LOGO_SVG,
                                title: selectedChannel.name,
                                subtitle: [selectedChannel.frequency, (selectedChannel.tagIds || selectedChannel.groupIds || []).map(gId => tags.find(g => g.id === gId)?.name).filter(Boolean).join(", ")].filter(Boolean).join(" · ")
                              });
                            }}
                          >
                            <ChannelLogoBadge 
                              logo={selectedChannel.logo} 
                              name={selectedChannel.name} 
                              sizeClass="w-10 h-10 rounded-xl" 
                              disabled={selectedChannel.disabled}
                              className="group-hover/headlogo:ring-2 group-hover/headlogo:ring-blue-500 shadow-xs"
                            />
                            <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover/headlogo:opacity-100 transition-opacity rounded-xl flex items-center justify-center pointer-events-none">
                              <ZoomIn className="w-4 h-4 text-white drop-shadow-xs" />
                            </div>
                          </div>
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className={`font-bold text-sm leading-tight ${selectedChannel.disabled ? "text-slate-600 line-through decoration-slate-300" : "text-slate-800"}`}>
                                {selectedChannel.name}
                              </h3>
                              {selectedChannel.disabled ? (
                                <span className="bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 shadow-2xs">
                                  <PowerOff className="w-3 h-3 text-amber-700" /> 已停播（仅留存记录，不导出）
                                </span>
                              ) : (
                                <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
                                  <Radio className="w-3 h-3 text-emerald-600" /> 播送中（正常导出）
                                </span>
                              )}
                              <div className="flex flex-wrap items-center gap-1">
                                {(selectedChannel.tagIds || selectedChannel.groupIds || []).map((gId) => {
                                  const tagName = tags.find(g => g.id === gId)?.name;
                                  if (!tagName) return null;
                                  return (
                                    <span key={gId} className="bg-indigo-50 text-indigo-700 border border-indigo-100/80 text-[10px] font-bold px-2 py-0.5 rounded-md">
                                      {tagName}
                                    </span>
                                  );
                                })}
                                {(!selectedChannel.tagIds || selectedChannel.tagIds.length === 0) && (!selectedChannel.groupIds || selectedChannel.groupIds.length === 0) && (
                                  <span className="bg-slate-100 text-[10px] text-slate-500 px-2 py-0.5 rounded">未分组</span>
                                )}
                              </div>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              别名(Aliases): <span className="font-mono bg-slate-50 px-1 rounded">{selectedChannel.alias.join(" / ") || "无"}</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2.5">
                          <button
                            onClick={() => handleToggleChannelDisabled(selectedChannel)}
                            className={`text-[11px] font-bold px-3 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1.5 shadow-2xs ${
                              selectedChannel.disabled
                                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                : "bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200"
                            }`}
                            title={selectedChannel.disabled ? "恢复播送该频道，重新参与对外导出" : "标记停播，停止导出该频道的所有线路"}
                          >
                            {selectedChannel.disabled ? (
                              <>
                                <Radio className="w-3.5 h-3.5" />
                                恢复播送
                              </>
                            ) : (
                              <>
                                <PowerOff className="w-3.5 h-3.5" />
                                标记停播
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => lookupEPG(selectedChannel)}
                            disabled={epgLoading}
                            className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold px-3 py-1.5 rounded-xl transition cursor-pointer flex items-center"
                          >
                            <Calendar className="w-3.5 h-3.5 mr-1" />
                            {epgLoading ? "正在载入EPG..." : "匹配 EPG 导视预览"}
                          </button>
                          <button
                            onClick={openSourceCreate}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-3.5 py-1.5 rounded-xl transition shadow flex items-center cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 mr-1" />
                            新增加播线路
                          </button>
                        </div>
                      </div>

                      {/* Notice banner when channel is discontinued/disabled */}
                      {selectedChannel.disabled && (
                        <div className="bg-amber-50/80 border border-amber-200/90 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-800 animate-fade-in" id="channel_disabled_alert">
                          <PowerOff className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <p className="font-bold flex items-center gap-1">
                              此电台已被标记为「已停播」状态
                            </p>
                            <p className="text-[11px] text-amber-700 mt-0.5 leading-relaxed">
                              该电台的元数据及关联的 {selectedChannel.sources.length} 条线路仅用于历史记录与留存。系统在生成 M3U、TXT、JSON 及 EPG 导视输出时已自动将其过滤排除，不会向第三方客户端提供该电台。若频道恢复广播，点击右上角「恢复播送」即可重新激活。
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Dynamic EPG timeline drawer if requested */}
                      {epgGuide && (
                        <div className="bg-indigo-50/40 p-4 rounded-xl border border-indigo-100 space-y-3" id="epg_preview_box">
                          <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                            <span className="flex items-center gap-1.5 flex-wrap">
                              <Clock className="w-4 h-4 mr-1 text-indigo-600" />
                              EPG 实时节目导视表 [ {epgGuide.epgId} ]
                              {epgGuide.source && (
                                <span className={`px-1.5 py-0.5 text-[9px] rounded font-bold flex items-center shrink-0 border ${epgGuide.isSimulated ? 'bg-amber-100 text-amber-800 border-amber-200' : 'bg-emerald-100 text-emerald-800 border-emerald-200'}`}>
                                  来源: {epgGuide.source}
                                </span>
                              )}
                              {epgGuide.qingtingId && (
                                <span className="px-1.5 py-0.5 bg-teal-100 text-teal-800 border border-teal-200 text-[9px] rounded font-bold flex items-center shrink-0">
                                  蜻蜓FM ID: {epgGuide.qingtingId}
                                </span>
                              )}
                              {epgGuide.isSimulated && !epgGuide.source && (
                                <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 border border-amber-200 text-[9px] rounded font-bold flex items-center shrink-0">
                                  ⚠️ 未成功匹配外部源 (使用本地默认模版模拟)
                                </span>
                              )}
                            </span>
                            <button className="text-[10px] text-slate-400 font-semibold cursor-pointer" onClick={()=>setEpgGuide(null)}>关闭预览</button>
                          </div>

                          {epgGuide.isSimulated && selectedChannel && (
                            <div className="bg-amber-50/60 p-3 rounded-lg border border-amber-100/60 text-xs text-amber-800 space-y-2">
                              <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                                <span><b>智能校准提示：</b>当前的外部 EPG ID (<b>{epgGuide.epgId}</b>) 尚未能在启用的外部源中检索到今日节目数据。您可以使用 Gemini AI 基于频道名智能校正匹配。</span>
                                <button 
                                  onClick={() => runAiRecommend(selectedChannel.id, selectedChannel.name)}
                                  disabled={aiRecommendLoading}
                                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] px-3 py-1.5 rounded-lg transition flex items-center shrink-0 disabled:bg-slate-300 cursor-pointer"
                                >
                                  {aiRecommendLoading ? "🤖 AI正在搜寻中..." : "🤖 启动 AI 智能校准纠错"}
                                </button>
                              </div>
                              
                              {aiRecommendError && (
                                <p className="text-[10px] text-rose-600 font-bold bg-rose-55 p-1 px-2 rounded">{aiRecommendError}</p>
                              )}

                              {aiRecommends.length > 0 && (
                                <div className="space-y-1.5 pt-1">
                                  <p className="text-[10px] font-bold text-indigo-800">Gemini AI 为您智能解析推荐的最佳匹配（点击直接自动更正并保存）：</p>
                                  <div className="flex flex-col gap-1.5">
                                    {aiRecommends.map((rec) => (
                                      <div 
                                        key={rec.epgId}
                                        onClick={async () => {
                                          try {
                                            const res = await fetch(`/api/channels/${selectedChannel.id}`, {
                                              method: "PUT",
                                              headers: { "Content-Type": "application/json" },
                                              body: JSON.stringify({ epgId: rec.epgId })
                                            });
                                            if (res.ok) {
                                              showFeedback("success", `EPG ID 已成功纠正为 "${rec.epgId}"`);
                                              setAiRecommends([]);
                                              fetchData();
                                              const updatedCh = { ...selectedChannel, epgId: rec.epgId };
                                              setSelectedChannel(updatedCh);
                                              // Immediately re-trigger fetching with newly saved channel values
                                              const previewRes = await fetch(`/api/epg/guide?channelId=${selectedChannel.id}`);
                                              if (previewRes.ok) {
                                                const previewData = await previewRes.json();
                                                setEpgGuide(previewData);
                                              }
                                            } else {
                                              showFeedback("error", "更新失败");
                                            }
                                          } catch (_) {
                                            showFeedback("error", "网络连接异常");
                                          }
                                        }}
                                        className="bg-white hover:bg-indigo-50 p-2 rounded-lg border border-indigo-100 flex justify-between items-center transition cursor-pointer hover:scale-[1.005]"
                                      >
                                        <div className="space-y-0.5">
                                          <div className="flex items-center gap-1.5">
                                            <span className="font-mono text-[9px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">{rec.epgId}</span>
                                            <span className="font-bold text-slate-705 text-[10px]">({rec.displayName})</span>
                                          </div>
                                          <p className="text-[9px] text-slate-500">{rec.reason}</p>
                                        </div>
                                        <div className="flex flex-col items-end gap-0.5 shrink-0 ml-1">
                                          <span className="text-[8px] bg-emerald-50 text-emerald-700 font-bold px-1 rounded-sm">
                                            置信度: {(rec.confidence * 100).toFixed(0)}%
                                          </span>
                                          <span className="text-[8px] text-indigo-500 font-semibold">点击一键应用并重新加载 ❯</span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                          
                          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 max-h-48 overflow-y-auto pt-1">
                            {epgGuide.programs.map((p, idx) => (
                              <div key={idx} className="p-2 bg-white rounded-lg border border-indigo-100/40 flex flex-col justify-between">
                                <span className="font-mono text-[9px] font-bold text-indigo-600">{p.time}</span>
                                <span className="text-[11px] font-semibold text-slate-700 truncate block mt-0.5">{p.title}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Display playback source lines */}
                      <div className="space-y-3" id="sources_panel_list">
                        <div className="flex flex-col gap-2.5">
                          <div className="flex justify-between items-center bg-slate-50/50 p-2.5 rounded-xl border border-slate-100">
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                className="w-3.5 h-3.5 text-indigo-600 border-slate-300 rounded focus:ring-blue-500 cursor-pointer"
                                checked={selectedChannel.sources.length > 0 && selectedChannel.sources.every(src => selectedSourceIds.includes(src.id))}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    const idsToSelect = selectedChannel.sources.map(src => src.id);
                                    setSelectedSourceIds(prev => Array.from(new Set([...prev, ...idsToSelect])));
                                  } else {
                                    const idsToDeselect = selectedChannel.sources.map(src => src.id);
                                    setSelectedSourceIds(prev => prev.filter(id => !idsToDeselect.includes(id)));
                                  }
                                }}
                              />
                              <span className="text-xs font-bold text-slate-500">已接入线路列表 ({selectedChannel.sources.length} 条)</span>
                            </div>
                          </div>

                          {selectedSourceIds.length > 0 && (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-emerald-50/80 border border-emerald-100 rounded-xl px-2.5 py-2 sm:py-1.5 gap-2 sm:gap-0 transition-all duration-200 animate-slide-in">
                              <span className="text-[10px] font-bold text-emerald-700">已选 {selectedSourceIds.length} 条线路</span>
                              <div className="flex flex-wrap gap-1.5 animate-fade-in w-full sm:w-auto">
                                <button
                                  onClick={() => openBatchSourceEditModal()}
                                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg transition shadow-xs cursor-pointer flex items-center gap-1"
                                >
                                  <Layers className="w-3.5 h-3.5" />
                                  批量修改省份
                                </button>
                                <button
                                  onClick={() => handleBatchSourceDelete()}
                                  className="bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg transition shadow-xs cursor-pointer flex items-center gap-1"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  批量删除
                                </button>
                                <button
                                  onClick={() => setSelectedSourceIds([])}
                                  className="bg-slate-200 hover:bg-slate-300 text-slate-600 text-[10px] font-bold px-2.5 py-1 rounded-lg transition cursor-pointer"
                                >
                                  取消
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                        
                        {selectedChannel.sources.length === 0 ? (
                          <div className="flex flex-col items-center justify-center py-16 text-slate-350 border border-dashed rounded-2xl border-slate-200">
                            <Compass className="w-12 h-12 stroke-[1]" />
                            <p className="text-xs font-medium mt-1">此频道没有任何直播线路，点击上方按钮新增</p>
                          </div>
                        ) : (
                          <div className="space-y-2.5 pr-1">
                            {selectedChannel.sources.map((src, index) => {
                              const isChecked = selectedSourceIds.includes(src.id);
                              return (
                                <div 
                                  key={src.id} 
                                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-colors ${
                                    isChecked ? "bg-blue-50/20 border-blue-200" :
                                    src.status === "active" ? "bg-emerald-50/15 border-emerald-100" :
                                    src.status === "inactive" ? "bg-rose-50/15 border-rose-100" : "bg-slate-50/30 border-slate-200"
                                  }`}
                                >
                                  <div className="min-w-0 flex-1 flex items-center gap-3">
                                    <input
                                      type="checkbox"
                                      className="w-3.5 h-3.5 text-blue-600 border-slate-300 rounded focus:ring-blue-500 cursor-pointer flex-shrink-0"
                                      checked={isChecked}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setSelectedSourceIds(prev => [...prev, src.id]);
                                        } else {
                                          setSelectedSourceIds(prev => prev.filter(id => id !== src.id));
                                        }
                                      }}
                                    />
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <div className="flex items-center gap-2">
                                        <span className="font-bold text-slate-400 font-mono select-none">#{index + 1}</span>
                                        
                                        
                                        
                                        {/* Connectivity Latency Status Pill */}
                                        {src.status === "active" && (
                                          <span className="text-emerald-700 font-bold bg-emerald-100/50 px-1.5 py-0.5 rounded text-[10px] font-mono">
                                            有效/可用{src.latency !== undefined ? ` (${src.latency}ms)` : ""}
                                          </span>
                                        )}
                                        {src.status === "inactive" && (
                                          <span className="text-rose-700 font-bold bg-rose-100/50 px-1.5 py-0.5 rounded text-[10px]">
                                            失效/离线
                                          </span>
                                        )}
                                        {src.status === "checking" && (
                                          <span className="text-blue-700 font-bold bg-blue-100 animate-pulse px-1.5 py-0.5 rounded text-[10px]">
                                            测试中
                                          </span>
                                        )}
                                        {src.status === "unknown" && (
                                          <span className="text-slate-500 font-bold bg-slate-100 px-1.5 py-0.5 rounded text-[10px]">
                                            未测试
                                          </span>
                                        )}
                                      </div>
                                      
                                      <p className="font-mono text-[10px] text-slate-500 truncate select-all">{src.url}</p>
                                    </div>
                                  </div>

                                  <div className="flex gap-2 flex-shrink-0 self-end sm:self-auto items-center">
                                    <button 
                                      onClick={() => openSourceEdit(src)}
                                      className="p-2 border border-slate-200 hover:border-slate-350 bg-white rounded-lg hover:bg-slate-50 transition text-slate-600 p-1.5"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button 
                                      onClick={() => handleDeleteSource(src.id)}
                                      className="p-2 border border-rose-200 hover:border-rose-350 bg-white rounded-lg hover:bg-rose-50 transition text-rose-500 p-1.5"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-300 flex flex-col items-center justify-center min-h-[400px] h-full" id="no_channel_selected">
                      <Radio className="w-16 h-16 stroke-[1.2] opacity-50 mb-3" />
                      <p className="text-xs font-semibold">请先在左侧频道列表中选定一个频道</p>
                      <p className="text-[11px] text-slate-400 mt-1">选定后，你可以为其增加直播线路、匹配预览 EPG 或批量删除线路。</p>
                    </div>
                  )}
                </div>

              </div>
              </div>
              )}

              {channelSubTab === "sources" && (
                <div className="space-y-6 animate-fade-in" id="global_sources_pane">
                  {/* Top Stats Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" id="global_sources_stats">
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">当前匹配总线路</span>
                        <div className="text-xl font-black text-slate-800 mt-1 font-mono">{filteredGlobalSources.length} <span className="text-xs text-slate-500 font-sans">条</span></div>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-slate-50 text-slate-600 flex items-center justify-center border border-slate-100">
                        <Compass className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">有效/可用线路</span>
                        <div className="text-xl font-black text-emerald-600 mt-1 font-mono">
                          {filteredGlobalSources.filter(s => s.status === "active").length} <span className="text-xs text-slate-500 font-sans">条</span>
                        </div>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
                        <CheckCircle className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">失效/离线线路</span>
                        <div className="text-xl font-black text-rose-600 mt-1 font-mono">
                          {filteredGlobalSources.filter(s => s.status === "inactive").length} <span className="text-xs text-slate-500 font-sans">条</span>
                        </div>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100">
                        <XCircle className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">测试中/未测试线路</span>
                        <div className="text-xl font-black text-amber-600 mt-1 font-mono">
                          {filteredGlobalSources.filter(s => s.status === "checking" || s.status === "unknown").length} <span className="text-xs text-slate-500 font-sans">条</span>
                        </div>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100">
                        <Activity className="w-5 h-5" />
                      </div>
                    </div>
                  </div>

                  {/* 全局并发测速工作区 */}
                  <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200" id="speed_test_center">
                    
                    {/* 服务端极速多线程测速 */}
                    <div className="bg-white p-5 rounded-xl border border-slate-150 shadow-xs flex flex-col justify-between space-y-4" id="server_side_test_scheme">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <h4 className="font-extrabold text-slate-800 text-sm flex items-center gap-1.5 leading-snug">
                            <Layers className="w-4 h-4 text-indigo-550 shrink-0" />
                            服务端全网异步多线程测速（云端策略）
                          </h4>
                        </div>
                        <p className="text-[11px] text-slate-500 leading-relaxed font-semibold">
                          利用云端高带宽服务器容器，直接下发全局异步并发测速任务。可以通过下方的高级过滤器或选择列表精确隔离某一特定线路进行测试！
                        </p>
                      </div>

                      <div className="bg-slate-50/60 p-4 rounded-xl space-y-3.5 border border-slate-100 text-xs text-slate-650">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
                          <span className="font-bold text-[11px] text-slate-600">并发线程数 (Concurrency)：</span>
                          <div className="flex gap-1 shrink-0">
                            {[4, 8, 16, 24, 32].map((num) => (
                              <button
                                key={num}
                                onClick={() => setClientThreadCount(num)}
                                className={`px-2 py-0.5 rounded text-[10px] font-black transition cursor-pointer ${
                                  clientThreadCount === num ? "bg-indigo-600 text-white" : "bg-white text-slate-500 border border-slate-200 hover:bg-slate-50"
                                }`}
                              >
                                {num}
                              </button>
                            ))}
                          </div>
                        </div>

                        {testingStatus.status === "running" ? (
                          <div className="space-y-2 py-1 animate-pulse">
                            <div className="flex justify-between items-center text-[10px] font-black text-indigo-700">
                              <span className="flex items-center gap-1">
                                <Activity className="w-3.5 h-3.5 animate-spin text-indigo-550" />
                                正在执行后端云测速中...
                              </span>
                              <span>{testingStatus.checked} / {testingStatus.total} ({Math.round((testingStatus.checked / (testingStatus.total || 1)) * 100)}%)</span>
                            </div>
                            <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                              <div 
                                className="bg-indigo-600 h-full rounded-full transition-all duration-300"
                                style={{ width: `${(testingStatus.checked / (testingStatus.total || 1)) * 100}%` }}
                              />
                            </div>
                            <button
                              onClick={async () => {
                                try {
                                  const res = await fetch("/api/sources/test-cancel", { method: "POST" });
                                  if (res.ok) showFeedback("success", "已向后台终止测速");
                                } catch (_) {}
                              }}
                              className="w-full py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 text-[10px] font-black rounded-lg transition text-center cursor-pointer"
                            >
                              🛑 强行终止云测速任务
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2 pt-1">
                            <button
                              onClick={async () => {
                                try {
                                  const res = await fetch("/api/sources/test", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                      concurrency: clientThreadCount,
                                      status: globalSourceStatus,
                                      sourceIds: selectedGlobalSourceIds.length > 0 ? selectedGlobalSourceIds : undefined
                                    })
                                  });
                                  if (res.ok) {
                                    showFeedback("success", "已成功向后台发送过滤线路并发测速命令！");
                                    setSelectedGlobalSourceIds([]);
                                  } else {
                                    const err = await res.json();
                                    showFeedback("error", err.error || "提发测速失败");
                                  }
                                } catch (_) {
                                  showFeedback("error", "连接故障");
                                }
                              }}
                              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-xl transition cursor-pointer shadow-md shadow-indigo-150 flex items-center justify-center gap-1.5"
                            >
                              <Zap className="w-4 h-4" />
                              {selectedGlobalSourceIds.length > 0 
                                ? `针对已选 ${selectedGlobalSourceIds.length} 条线路发起服务端测速` 
                                : "针对当前过滤器匹配的所有线路下发测速"}
                            </button>
                            <p className="text-[10px] text-slate-400 font-medium leading-relaxed">
                              💡 高频技巧：通过下方过滤器框选特定运营商或特定地域省份后，点按此按钮将只对该子类别的线路执行云测试。
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                  </div>

                  {/* Multi-Dimensional Filters Card */}
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4" id="global_sources_filters_card">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Filter className="w-4 h-4 text-indigo-505" />
                        全域线路多维智能过滤器 & 全天候排查
                      </div>
                      <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full font-bold">
                        覆盖全站 {channels.reduce((acc, c) => acc + (c.sources ? c.sources.length : 0), 0)} 条活跃广播流
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[10px] uppercase font-bold text-slate-400 block">搜索频道或流链接</label>
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input 
                            type="text"
                            value={globalSourceSearch}
                            onChange={(e) => setGlobalSourceSearch(e.target.value)}
                            placeholder="如: cctv, m3u8, rst..."
                            className="w-full text-xs pl-8 pr-3 p-2.5 border border-slate-200 rounded-xl bg-slate-50 focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                      </div>
                      
                                            <div className="space-y-1.5">
                        <label className="text-[10px] uppercase font-bold text-slate-400 block">物理线路网络状态</label>
                        <select
                          value={globalSourceStatus}
                          onChange={(e) => setGlobalSourceStatus(e.target.value)}
                          className="w-full text-xs p-2.5 border border-slate-200 rounded-xl bg-slate-50 focus:outline-none focus:border-indigo-500 font-bold"
                        >
                          <option value="all">全部网络状态 (不限)</option>
                          <option value="active">🟢 有效/可用 (Active)</option>
                          <option value="inactive">🔴 失效/离线 (Inactive)</option>
                          <option value="checking">🟡 测试中 (Checking)</option>
                          <option value="unknown">⚪ 未测试 (Unknown)</option>
                        </select>
                      </div>
                    </div>

                    {(globalSourceSearch  || globalSourceStatus !== "all") && (
                      <div className="flex justify-between items-center pt-2 border-t border-slate-100">
                        <span className="text-[10px] text-slate-400 font-semibold">🔍 当前筛选出 {filteredGlobalSources.length} 条符合物理描述的直播源</span>
                        <button 
                          onClick={() => {
                            setGlobalSourceSearch("");
                                                        setGlobalSourceStatus("all");
                          }}
                          className="text-xs font-bold text-slate-500 hover:text-indigo-650 flex items-center gap-1.5 transition-all cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          清空当前过滤条件
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Batch Actions Bar for Global Sources */}
                  {selectedGlobalSourceIds.length > 0 && (
                    <div className="bg-indigo-50/50 border border-indigo-100 p-5 rounded-2xl flex flex-col md:flex-row gap-4 items-center justify-between shadow-xs animate-slide-in" id="global_sources_batch_bar">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold font-mono shadow-md shadow-indigo-650/10">
                          {selectedGlobalSourceIds.length}
                        </div>
                        <div>
                          <div className="text-xs font-black text-indigo-950">跨频道批量操控生效中</div>
                          <p className="text-[10px] text-indigo-700 font-semibold mt-0.5">您已选定了多个电台频道的直播拉流。您可以将其一键删除、跨地域归属修改或调度测速。</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => {
                            setBatchGlobalSourceForm({ status: "" });
                            setIsBatchGlobalSourceModalOpen(true);
                          }}
                          className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition shadow-md shadow-indigo-500/10 cursor-pointer flex items-center gap-1.5"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          批量套用属性
                        </button>
                        <button
                          onClick={handleGlobalBatchTest}
                          className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition shadow-md shadow-blue-500/10 cursor-pointer flex items-center gap-1.5"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          对齐多线程测速
                        </button>
                        <button
                          onClick={handleGlobalBatchDelete}
                          className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition shadow-md shadow-rose-500/10 cursor-pointer flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          一键批量强制清空
                        </button>
                        <button
                          onClick={() => setSelectedGlobalSourceIds([])}
                          className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-500 text-xs font-bold px-4 py-2.5 rounded-xl transition-all cursor-pointer shadow-xs"
                        >
                          取消选择
                        </button>
                      </div>
                    </div>
                  )}

                  {/* List / Table of Global Sources */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden" id="global_sources_list_card">
                    {filteredGlobalSources.length === 0 ? (
                      <div className="text-center py-20 bg-slate-50/20 m-4 rounded-xl border-2 border-dashed border-slate-100 flex flex-col items-center justify-center">
                        <Compass className="w-12 h-12 text-slate-300 stroke-[1.2] mb-3" />
                        <h4 className="font-bold text-slate-800 text-sm">未能找到匹配任何流媒体线路</h4>
                        <p className="text-[11px] text-slate-400 mt-1 max-w-sm leading-relaxed font-semibold">无满足当前运营商、省份、连通性及搜素输入限制的物理线路，请清理当前过滤器重试。</p>
                      </div>
                    ) : (
                      <>
                        <div className="overflow-x-auto max-h-[600px] overflow-y-auto no-scrollbar">
                          <table className="w-full min-w-[600px] text-left border-collapse" id="global_sources_table">
                            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 shadow-xs z-10">
                              <tr className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                                <th className="py-4 px-4 w-12 text-center">
                                  <input 
                                    type="checkbox"
                                    className="w-4 h-4 text-indigo-650 border-slate-300 rounded focus:ring-indigo-500 cursor-pointer"
                                    checked={filteredGlobalSources.length > 0 && filteredGlobalSources.every(s => selectedGlobalSourceIds.includes(s.id))}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        const allIds = filteredGlobalSources.map(s => s.id);
                                        setSelectedGlobalSourceIds(prev => Array.from(new Set([...prev, ...allIds])));
                                      } else {
                                        const allIds = filteredGlobalSources.map(s => s.id);
                                        setSelectedGlobalSourceIds(prev => prev.filter(id => !allIds.includes(id)));
                                      }
                                    }}
                                  />
                                </th>
                                <th className="py-4 px-3 w-48">所属电台频道</th>
                                <th className="py-4 px-3 hidden md:table-cell">全量播放播放源链接</th>
                                <th className="py-4 px-3 w-32 hidden sm:table-cell">网络连通状态</th>
                                <th className="py-4 px-4 w-32 text-right">线路日常管理</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-xs text-slate-650">
                              {slicedGlobalSources.map((item) => {
                              const isChecked = selectedGlobalSourceIds.includes(item.id);
                              return (
                                <tr key={item.id} className={`hover:bg-slate-50/50 transition-colors ${isChecked ? "bg-indigo-50/20" : ""}`}>
                                  <td className="py-3.5 px-4 text-center">
                                    <input 
                                      type="checkbox"
                                      className="w-4 h-4 text-indigo-650 border-slate-300 rounded focus:ring-indigo-500 cursor-pointer"
                                      checked={isChecked}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setSelectedGlobalSourceIds(prev => [...prev, item.id]);
                                        } else {
                                          setSelectedGlobalSourceIds(prev => prev.filter(id => id !== item.id));
                                        }
                                      }}
                                    />
                                  </td>
                                  <td className="py-3.5 px-3">
                                    <div className="flex items-center gap-2">
                                      <div 
                                        className="relative group/sourcelogo cursor-zoom-in shrink-0" 
                                        title="点击放大查看台标"
                                        onClick={() => openEnlargedLogo({ url: item.channelLogo || DEFAULT_FALLBACK_LOGO_SVG, title: item.channelName })}
                                      >
                                        <ChannelLogoBadge 
                                          logo={item.channelLogo} 
                                          name={item.channelName} 
                                          sizeClass="w-5.5 h-5.5 rounded" 
                                          disabled={item.channelDisabled}
                                          className="group-hover/sourcelogo:ring-2 group-hover/sourcelogo:ring-indigo-400"
                                        />
                                        <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover/sourcelogo:opacity-100 transition-opacity rounded flex items-center justify-center pointer-events-none">
                                          <ZoomIn className="w-2.5 h-2.5 text-white" />
                                        </div>
                                      </div>
                                      <div className="truncate max-w-[140px]">
                                        <span className={`font-extrabold text-xs block truncate ${item.channelDisabled ? "text-slate-500 line-through decoration-slate-300" : "text-slate-800"}`} title={item.channelName}>{item.channelName}</span>
                                        {item.channelDisabled && (
                                          <span className="text-[9px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-1 py-0.2 rounded inline-flex items-center gap-0.5 mt-0.5">
                                            <PowerOff className="w-2.5 h-2.5 text-amber-700" /> 已停播
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-3 font-mono hidden md:table-cell">
                                    <div className="flex items-center gap-2">
                                      <span className="truncate max-w-sm block text-slate-500 select-all font-semibold" title={item.url}>{item.url}</span>
                                      <button 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          navigator.clipboard.writeText(item.url);
                                          showFeedback("success", "直播源拉流链接已拷贝！");
                                        }}
                                        className="p-1 hover:bg-slate-100 text-slate-400 hover:text-slate-700 rounded transition"
                                        title="拷贝流地址"
                                      >
                                        <Copy className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                  
                                  
                                  <td className="py-3.5 px-3 hidden sm:table-cell">
                                    <div className="flex items-center gap-2">
                                      <span className={`w-2 h-2 rounded-full ${
                                        item.status === "active" ? "bg-emerald-500 shadow-xs shadow-emerald-500" :
                                        item.status === "inactive" ? "bg-rose-500 shadow-xs shadow-rose-500" :
                                        item.status === "checking" ? "bg-amber-500 animate-pulse shadow-xs shadow-amber-500" : "bg-slate-350"
                                      }`} />
                                      <span className="font-extrabold text-slate-700">
                                        {item.status === "active" ? "有效/可用" :
                                         item.status === "inactive" ? "失效/离线" :
                                         item.status === "checking" ? "测试中" : "未测试"}
                                      </span>
                                      {item.latency !== undefined && (
                                        <span className="text-[10px] text-slate-400 font-black font-mono">({item.latency}ms)</span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-4 text-right space-x-2.5">
                                    <button 
                                      onClick={async (e) => {
                                        e.stopPropagation();
                                        try {
                                          const res = await fetch("/api/sources/test", {
                                            method: "POST",
                                            headers: { "Content-Type": "application/json" },
                                            body: JSON.stringify({ sourceIds: [item.id] })
                                          });
                                          if (res.ok) {
                                            showFeedback("success", "已向后台提交独立测速...");
                                            fetchData();
                                          } else {
                                            showFeedback("error", "测速指令异常");
                                          }
                                        } catch (_) {
                                          showFeedback("error", "连接通信故障");
                                        }
                                      }}
                                      className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer transition-all"
                                    >
                                      测速
                                    </button>
                                    <button 
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const c = channels.find(ch => ch.id === item.channelId);
                                        if (c) {
                                          setSelectedChannel(c);
                                          setEditingSource(item);
                                          setSourceForm({
                                            url: item.url,
                                            
                                                                                      });
                                          setIsSourceModalOpen(true);
                                        }
                                      }}
                                      className="text-[11px] font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer transition-all"
                                    >
                                      编辑
                                    </button>
                                    <button 
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const c = channels.find(ch => ch.id === item.channelId);
                                        if (!c) return;
                                        triggerConfirm(
                                          "删除直播流线路",
                                          `您即将从电台频道 [${c.name}] 中永久物理删除此条拉流线路。确认后数据无法撤回！`,
                                          async () => {
                                            try {
                                              const res = await fetch(`/api/channels/${c.id}/sources/${item.id}`, {
                                                method: "DELETE"
                                              });
                                              if (res.ok) {
                                                showFeedback("success", "直播线路已断开连接并物理移除");
                                                fetchData();
                                              } else {
                                                showFeedback("error", "移除直播线路失败");
                                              }
                                            } catch (_) {
                                              showFeedback("error", "连接通信失效");
                                            }
                                          }
                                        );
                                      }}
                                      className="text-[11px] font-bold text-rose-500 hover:text-rose-700 hover:underline cursor-pointer transition-all"
                                    >
                                      删除
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      {filteredGlobalSources.length > slicedGlobalSources.length && (
                        <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex justify-center items-center">
                          <button
                            onClick={() => setGlobalSourcePage(prev => prev + 1)}
                            className="text-xs font-black text-indigo-650 hover:text-indigo-800 bg-indigo-50/80 hover:bg-indigo-100 px-5 py-2.5 rounded-xl transition cursor-pointer flex items-center gap-1.5 shadow-xs"
                          >
                            显示更多物理线路 (已显示 {slicedGlobalSources.length} / 共 {filteredGlobalSources.length} 条)
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
                </div>
              )}
            </div>
          )}

          {/* VIEW: SUBSCRIPTIONS & MANUAL BULK IMPORT */}
          {activeTab === "sync" && (
            <div className="space-y-8 animate-fade-in" id="tab_sync_view">
              
              {/* Top informational alerting banner */}
              <div className="bg-blue-50/50 p-5 rounded-2xl border border-blue-100 flex items-start gap-4" id="sync_alert">
                <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed text-blue-900">
                  <h4 className="font-bold">支持 GitHub 直播源及本地格式快速导入</h4>
                  <p className="mt-1">
                    系统内置强劲文件语法识别器，会自动根据后缀为 M3U 或 TXT 展开智能解析：
                    <br />• <b>M3U 规范:</b> 解析包含 <code>#EXTINF</code>, <code>tvg-logo</code>, <code>group-title</code> 等参数的高级频道元数据，并映射至标签中。
                    <br />• <b>TXT (标准播放器规范):</b> 解析 <code>标签名,#genre</code> 行与其下逗号分割的频道名和线路列表，自动建立关系结构。
                  </p>
                </div>
              </div>

              {/* GitHub Proxy Acceleration Settings Card */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4" id="github_proxy_settings_card">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                      <Settings className="w-5 h-5 animate-spin-hover" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm">GitHub 访问加速代理配置</h3>
                      <p className="text-xs text-slate-400 mt-0.5">当订阅源/同步目标包含 github.com 或 raw.githubusercontent.com 时，自动使用该代理进行解析加速</p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 items-center">
                  <div className="relative flex-1 w-full">
                    <input
                      type="text"
                      value={githubProxyInput}
                      onChange={(e) => setGithubProxyInput(e.target.value)}
                      placeholder="例如: https://mirror.ghproxy.com  或  https://ghproxy.net"
                      className="w-full pl-4 pr-24 py-2.5 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 bg-slate-50 text-slate-700 placeholder-slate-400 font-mono"
                    />
                    {githubProxy && (
                      <div className="absolute right-3 top-2.5 flex items-center text-emerald-600 gap-1" title="当前已启用代理">
                        <Check className="w-4 h-4 stroke-[3]" />
                        <span className="text-[10px] font-bold">已启用</span>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={saveGithubProxy}
                    disabled={isSavingProxy}
                    className="w-full sm:w-auto px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold text-xs rounded-xl shadow transition duration-150 cursor-pointer text-center flex-shrink-0"
                  >
                    {isSavingProxy ? "正在保存..." : "保存代理配置"}
                  </button>
                  {githubProxy && (
                    <button
                      onClick={async () => {
                        setIsSavingProxy(true);
                        try {
                          const res = await fetch("/api/settings", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ githubProxy: "" })
                          });
                          if (res.ok) {
                            setGithubProxy("");
                            setGithubProxyInput("");
                            showFeedback("success", "GitHub 代理已成功清除并禁用");
                          }
                        } catch (err) {
                          showFeedback("error", "清除代理失败");
                        } finally {
                          setIsSavingProxy(false);
                        }
                      }}
                      className="w-full sm:w-auto px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs rounded-xl transition cursor-pointer text-center flex-shrink-0"
                    >
                      清空并禁用
                    </button>
                  )}
                </div>
                <div className="text-[11px] text-slate-400">
                  💡 注意：留空并保存即可<b>直接连接</b>拉取 GitHub 原源。如果遇到 GitHub 连接超时、无法拉取或白屏问题，推荐配置 <code>https://mirror.ghproxy.com</code> 或 <code>https://ghproxy.net</code>。
                </div>
              </div>

              {/* AI Provider Settings Card */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4" id="ai_settings_card">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                      <Settings className="w-5 h-5 animate-spin-hover" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm">AI 智能接口配置</h3>
                      <p className="text-xs text-slate-400 mt-0.5">选择并配置 AI 服务以解锁智能补全、EPG 自动匹配等功能</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1.5 block">选择 AI 服务商</label>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { id: 'gemini', name: 'Google Gemini' },
                        { id: 'openai', name: 'OpenAI' },
                        { id: 'openrouter', name: 'OpenRouter' }
                      ].map(provider => (
                        <button
                          key={provider.id}
                          onClick={() => setAiProvider(provider.id)}
                          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${aiProvider === provider.id ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                        >
                          {provider.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {aiProvider === 'gemini' && (
                    <div className="space-y-3 animate-fade-in p-4 bg-slate-50 rounded-xl border border-slate-100">
                      <div>
                        <label className="text-[11px] font-bold text-slate-700 block mb-1">API Key</label>
                        <input
                          type="password"
                          value={geminiApiKeyInput}
                          onChange={(e) => setGeminiApiKeyInput(e.target.value)}
                          placeholder="AIzaSy..."
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono bg-white"
                        />
                      </div>
                    </div>
                  )}

                  {aiProvider === 'openai' && (
                    <div className="space-y-3 animate-fade-in p-4 bg-slate-50 rounded-xl border border-slate-100">
                      <div>
                        <label className="text-[11px] font-bold text-slate-700 block mb-1">API Key</label>
                        <input
                          type="password"
                          value={openaiApiKeyInput}
                          onChange={(e) => setOpenaiApiKeyInput(e.target.value)}
                          placeholder="sk-..."
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-700 block mb-1">Base URL (可选)</label>
                        <input
                          type="text"
                          value={openaiBaseUrlInput}
                          onChange={(e) => setOpenaiBaseUrlInput(e.target.value)}
                          placeholder="例如: https://api.openai.com/v1"
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-700 block mb-1">模型名称 (默认 gpt-4o-mini)</label>
                        <input
                          type="text"
                          value={openaiModelInput}
                          onChange={(e) => setOpenaiModelInput(e.target.value)}
                          placeholder="gpt-4o-mini"
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono bg-white"
                        />
                      </div>
                    </div>
                  )}

                  {aiProvider === 'openrouter' && (
                    <div className="space-y-3 animate-fade-in p-4 bg-slate-50 rounded-xl border border-slate-100">
                      <div>
                        <label className="text-[11px] font-bold text-slate-700 block mb-1">API Key</label>
                        <input
                          type="password"
                          value={openrouterApiKeyInput}
                          onChange={(e) => setOpenrouterApiKeyInput(e.target.value)}
                          placeholder="sk-or-v1-..."
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-700 block mb-1">模型名称 (默认 google/gemini-2.5-flash:free)</label>
                        <input
                          type="text"
                          value={openrouterModelInput}
                          onChange={(e) => setOpenrouterModelInput(e.target.value)}
                          placeholder="google/gemini-2.5-flash:free"
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono bg-white"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2 justify-end">
                    <button
                      onClick={saveAiSettings}
                      className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow transition duration-150 cursor-pointer text-center"
                    >
                      保存 AI 配置
                    </button>
                  </div>
                  
                  <div className="text-[11px] text-slate-400 mt-2">
                    💡 提示：留空则无法使用 AI 相关功能。系统环境变量 <code>GEMINI_API_KEY</code> 对 Gemini 始终生效。
                  </div>
                </div>
              </div>

              {/* 同步时新建频道策略设置 */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 animate-fade-in" id="auto_create_channel_settings_card">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                      <Radio className="w-5 h-5 animate-spin-hover" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm">自动同步频道与标签创建策略</h3>
                      <p className="text-xs text-slate-400 mt-0.5">控制在数据导入和订阅源同步过程中是否自动注册不存在的新频道及新标签分类</p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-slate-50 p-4 rounded-xl border border-slate-100 hover:bg-slate-100/50 transition gap-3">
                  <div className="flex-1 pr-2">
                    <span className="font-bold text-slate-700 text-xs block">允许在自动同步/导入时创建新频道与标签</span>
                    <span className="text-[11px] text-slate-400 mt-0.5 block leading-relaxed">
                      开启时：导入或同步源数据后，若发现未录入的频道名称及新分类，将被自动生成创建频道与标签；<br />
                      关闭时：不创建任何新频道或新标签，仅对系统中已存在的现有频道维护更新其对应的直播源线路。
                    </span>
                  </div>
                  <div className="relative flex items-center shrink-0 self-end sm:self-center">
                    <button
                      onClick={() => handleToggleAutoCreateChannel(!autoCreateChannel)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 focus:outline-none cursor-pointer ${
                        autoCreateChannel ? "bg-indigo-600" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-200 ${
                          autoCreateChannel ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* 导入匹配：直播源 URL → 平台 ID */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 animate-fade-in" id="stream_url_match_rules_card">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-teal-50 text-teal-600 rounded-xl">
                    <Wand2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800 text-sm">导入匹配：直播源 URL → 平台 ID</h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      名称/别名都匹配不到时，会从直播源 URL 解析出平台 ID 反查电台；命中后把本次导入的电台名称并入该电台的别名
                    </p>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 text-[11px] text-slate-500 leading-relaxed">
                  规则字段：<code className="text-indigo-600">platform</code>（qingtingId / radioCnId / ximalayaId / cnrId）、
                  <code className="text-indigo-600">pattern</code>（正则，第 1 个捕获组为 ID 数字）、
                  <code className="text-indigo-600">matchMode</code>（exact 精确匹配 / suffix 数字后缀候补）、
                  <code className="text-indigo-600">enabled</code>（是否启用）。
                </div>

                <textarea
                  value={streamUrlRulesDraft}
                  onChange={(e) => setStreamUrlRulesDraft(e.target.value)}
                  spellCheck={false}
                  rows={10}
                  className="w-full text-[11px] font-mono p-3 border border-slate-200 rounded-xl bg-slate-50 focus:border-indigo-500 focus:outline-none text-slate-800 leading-relaxed"
                  placeholder='[{"platform":"qingtingId","label":"蜻蜓FM","enabled":true,"pattern":"qingting\\.fm/(?:live/)?(\\d+)","matchMode":"exact"}]'
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleSaveStreamUrlRules}
                    disabled={isSavingStreamUrlRules}
                    className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white text-xs font-bold px-4 py-2 rounded-xl transition cursor-pointer"
                  >
                    {isSavingStreamUrlRules ? "保存中..." : "保存规则"}
                  </button>
                  <button
                    onClick={handleResetStreamUrlRules}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold px-4 py-2 rounded-xl transition cursor-pointer"
                  >
                    恢复默认
                  </button>
                </div>
              </div>

              {/* Grid dividing local paste vs remote subscription sync */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6" id="sync_configs_grid">
                
                {/* 1. M3U Web Paste File Upload & Import */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4 flex flex-col" id="manual_upload_box">
                  <h3 className="font-bold text-slate-800 text-sm flex items-center">
                    <Zap className="w-4 h-4 mr-2 text-indigo-500" /> 手动贴入或本地列表导入
                  </h3>
                  
                  <div className="space-y-3 flex-1 flex flex-col">
                    <div className="flex gap-4">
                      <label className="flex items-center gap-2 cursor-pointer font-semibold text-xs text-slate-600">
                        <input 
                          type="radio" 
                          name="paste_tp" 
                          checked={pasteType === "m3u"} 
                          onChange={() => setPasteType("m3u")}
                          className="text-indigo-600"
                        />
                        <span>M3U 播放列表格式</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer font-semibold text-xs text-slate-600">
                        <input 
                          type="radio" 
                          name="paste_tp" 
                          checked={pasteType === "txt"} 
                          onChange={() => setPasteType("txt")} 
                          className="text-indigo-600"
                        />
                        <span>TXT (纯文本便捷格式)</span>
                      </label>
                    </div>

                    <textarea
                      value={pasteContent}
                      onChange={(e) => setPasteContent(e.target.value)}
                      rows={12}
                      placeholder={
                        pasteType === "m3u" 
                        ? "#EXTM3U\n#EXTINF:-1 tvg-logo=\"https://img.png\" group-title=\"央视频道\",CCTV-1 综合\nhttp://ip:port/stream.m3u8"
                        : "央视频道,#genre\nCCTV-1 综合#北京电信,http://39.134.115/stream.m3u8\n卫视频道,#genre\n湖南卫视#长沙移动,http://112.50.31/tv.m3u8"
                      }
                      className="w-full flex-1 p-4 border border-slate-200 rounded-xl font-mono text-xs bg-slate-50 focus:outline-none focus:border-indigo-500 text-slate-700 leading-normal"
                    />

                    <div className="flex flex-col gap-3">
                      <button
                        onClick={handlePasteImport}
                        disabled={isImportingText}
                        className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow transition duration-150 cursor-pointer text-center"
                      >
                        {isImportingText ? "正在解析文件并写入缓存..." : "开始批量一键导入文本播放源"}
                      </button>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="py-3 bg-slate-600 hover:bg-slate-700 text-white font-bold text-xs rounded-xl shadow transition duration-150 cursor-pointer text-center flex items-center justify-center">
                          <Upload className="w-4 h-4 mr-2" />
                          导入数据 (CSV/JSON)
                          <input type="file" className="hidden" accept=".json,.csv" onChange={handleBulkDataImport} />
                        </label>
                        <label className="py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow transition duration-150 cursor-pointer text-center flex items-center justify-center" title="支持导入 Radio CN 电台列表 CSV 文件，自动正则提取播放源">
                          <Radio className="w-4 h-4 mr-2" />
                          导入 Radio CN 电台列表
                          <input type="file" className="hidden" accept=".csv" onChange={handleRadioCnCsvImport} />
                        </label>
                        <label className="py-3 bg-slate-500 hover:bg-slate-600 text-white font-bold text-xs rounded-xl shadow transition duration-150 cursor-pointer text-center flex items-center justify-center">
                          <Upload className="w-4 h-4 mr-2" />
                          导入 TVAtlas 数据
                          <input type="file" className="hidden" accept=".json" onChange={handleTVAtlasImport} />
                        </label>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Automated Scheduled GitHub Sync configurations */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200 flex flex-col space-y-4" id="scheduled_sync_box">
                  <div className="flex justify-between items-center pb-1 flex-wrap gap-2">
                    <h3 className="font-bold text-slate-800 text-sm">GitHub 直播源自动周期同步</h3>
                    <div className="flex items-center gap-2">
                      {syncConfigs.some(cfg => !cfg.disabled) && (
                        <button
                          onClick={triggerBatchSyncAll}
                          disabled={isBatchSyncing}
                          className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white px-3.5 py-1.5 rounded-xl font-bold text-[10px] transition cursor-pointer flex items-center gap-1 shadow-sm"
                        >
                          <RefreshCw className={`w-3 h-3 ${isBatchSyncing ? "animate-spin" : ""}`} />
                          {isBatchSyncing ? "批量同步中..." : "批量同步所有源"}
                        </button>
                      )}
                      
                      <button 
                        onClick={openSyncCreate}
                        className="text-indigo-600 hover:text-indigo-800 border-2 border-dashed border-indigo-200 hover:border-indigo-400 bg-indigo-50/50 px-3.5 py-1.5 rounded-xl font-bold text-[10px] transition cursor-pointer flex items-center"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        添加自动同步订阅
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 pb-2 border-y border-slate-100 space-y-2" id="subscription_backup_panel">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">数据订阅管理:</span>
                      <span className="text-[9px] text-slate-400">支持备份与快速暂存</span>
                    </div>
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 text-[11px]">
                      <button
                        onClick={handleExportSubscriptions}
                        className="text-emerald-600 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-3 py-2 sm:py-1.5 rounded-xl font-bold text-[11px] sm:text-[10.5px] transition cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                        title="下载当前配置到本地 JSON"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" /> 导出备份
                      </button>
                      <button
                        onClick={() => {
                          setImportSubscriptionsContent("");
                          setIsImportSubscriptionsOpen(true);
                        }}
                        className="text-violet-600 hover:text-violet-800 bg-violet-50 hover:bg-violet-100 px-3 py-2 sm:py-1.5 rounded-xl font-bold text-[11px] sm:text-[10.5px] transition cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                        title="通过导入 JSON 备份恢复订阅"
                      >
                        <Upload className="w-3.5 h-3.5 shrink-0" /> 导入备份
                      </button>
                      <button
                        onClick={handleQuickBackupSubscriptions}
                        className="text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-2 sm:py-1.5 rounded-xl font-bold text-[11px] sm:text-[10.5px] transition cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                        title="备份到浏览器缓存中"
                      >
                        <Copy className="w-3.5 h-3.5 shrink-0" /> 快速暂存
                      </button>
                      {isQuickBackupAvailable && (
                        <button
                          onClick={handleQuickRestoreSubscriptions}
                          className="text-amber-600 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 px-3 py-2 sm:py-1.5 rounded-xl font-bold text-[11px] sm:text-[10.5px] transition cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                          title="从缓存中加载订阅"
                        >
                          <RefreshCw className="w-3.5 h-3.5 shrink-0" /> 快速恢复
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-4 flex-1 overflow-y-auto max-h-[460px]">
                    {syncConfigs.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-20 text-slate-350">
                        <Compass className="w-14 h-14 stroke-[1]" />
                        <p className="text-xs font-semibold mt-2">暂无安排任何自动化定时同步源</p>
                      </div>
                    ) : (
                      syncConfigs.map((cfg) => (
                      <div 
                        key={cfg.id} 
                        className={`p-3.5 sm:p-4 rounded-xl border space-y-3 transition duration-150 min-w-0 overflow-hidden ${
                          cfg.disabled 
                            ? "border-rose-300 bg-rose-50/20 shadow-xs" 
                            : "border-slate-200 bg-slate-50/40"
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row justify-between sm:items-start gap-2 min-w-0">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-xs font-bold text-slate-800 break-all">{cfg.name}</p>
                              
                              {cfg.disabled && (
                                <span className="text-[9px] bg-rose-100 text-rose-800 font-bold px-1.5 py-0.5 rounded-sm border border-rose-200">
                                  ⚠️ 连续失败被禁用
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 font-mono mt-0.5 truncate w-full min-w-0 block" title={cfg.url}>{cfg.url}</p>
                          </div>
                          
                          <div className="flex items-center gap-2 flex-wrap shrink-0">
                            {/* Quick Switch Toggle */}
                            <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-xl border border-slate-200 shadow-2xs hover:border-slate-300 transition">
                              <span className="text-[9.5px] font-bold text-slate-500">{cfg.disabled ? "已禁用" : "启用中"}</span>
                              <button
                                onClick={() => toggleSyncDisabled(cfg.id, !!cfg.disabled)}
                                title={cfg.disabled ? "点击启用该源自动同步" : "点击关闭该源自动同步"}
                                className={`relative inline-flex h-4 w-7.5 items-center rounded-full transition-all duration-200 focus:outline-none cursor-pointer ${
                                  !cfg.disabled ? "bg-emerald-500" : "bg-slate-200 hover:bg-slate-300"
                                }`}
                              >
                                <span
                                  className={`inline-block h-2.5 w-2.5 transform rounded-full bg-white transition-transform duration-200 shadow-sm ${
                                    !cfg.disabled ? "translate-x-4" : "translate-x-1"
                                  }`}
                                />
                              </button>
                            </div>

                            <span className={`text-[9px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full ${
                              cfg.disabled ? "bg-rose-100 text-rose-700" :
                              cfg.autoSync ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"
                            }`}>
                              {cfg.disabled ? "已停止" : cfg.autoSync ? `定时 ${cfg.syncInterval}h` : "手动触发"}
                            </span>
                            
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                              cfg.disabled ? "bg-rose-100 text-rose-800 border border-rose-200" :
                              cfg.status === "success" ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100" :
                              cfg.status === "failed" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-500"
                            }`}>
                              {cfg.disabled ? "临时停用" :
                               cfg.status === "success" && "同步顺畅"}
                              {!cfg.disabled && cfg.status === "failed" && "同步断流"}
                              {cfg.status === "never" && "从未触发"}
                            </span>
                          </div>
                        </div>

                        {/* Last synced metadata message banner */}
                        <div className="text-[10px] text-slate-500 bg-white p-2.5 rounded-lg border border-slate-100 flex flex-col gap-1 min-w-0">
                          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-1 min-w-0">
                            <span className="truncate w-full min-w-0 font-medium text-slate-600" title={cfg.message || "准备拉取"}>
                              {cfg.message || "准备拉取"}
                            </span>
                            <span className="text-slate-400 font-mono shrink-0 bg-slate-50 px-1.5 py-0.5 rounded text-[9px] self-start sm:self-auto">
                              {cfg.lastSynced ? new Date(cfg.lastSynced).toLocaleTimeString() : "未同步"}
                            </span>
                          </div>
                          {cfg.consecutiveFailures && cfg.consecutiveFailures > 0 ? (
                            <div className="text-[9px] text-rose-600 flex items-center gap-1 bg-rose-50/50 p-1.5 rounded border border-rose-100 mt-1">
                              <span>⚠️ 连续重试失败计数: <b>{cfg.consecutiveFailures} / 3</b></span>
                              {cfg.disabled && <span>(已触发安全机制熔断自动禁用，需手动点击下方拉取重置)</span>}
                            </div>
                          ) : null}
                        </div>

                        {/* Quick action controls */}
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pt-1 border-t border-slate-100/60">
                          <button 
                            onClick={() => triggerManualSyncRun(cfg.id)}
                            className="text-indigo-600 hover:text-indigo-800 hover:underline text-[11px] font-bold flex items-center cursor-pointer py-1 active:scale-95"
                          >
                            <RefreshCw className="w-3 h-3 mr-1" /> {cfg.disabled ? "重试并重新启用同步" : "立即手动拉取并覆盖同步"}
                          </button>
                            
                          <div className="flex items-center gap-2 text-[11px]">
                            <button 
                              onClick={() => {
                                setEditingSync(cfg);
                                setSyncForm({
                                  name: cfg.name,
                                  url: cfg.url,
                                  type: cfg.type,
                                  autoSync: cfg.autoSync,
                                  syncInterval: cfg.syncInterval,
                                });
                                setIsSyncModalOpen(true);
                              }}
                              className="text-slate-500 hover:text-slate-800 font-semibold hover:underline py-1 active:scale-95 cursor-pointer"
                            >
                              编辑设置
                            </button>
                            <span className="text-slate-300">|</span>
                            <button 
                              onClick={() => handleDeleteSync(cfg.id)}
                              className="text-rose-500 hover:text-rose-700 font-semibold hover:underline py-1 active:scale-95 cursor-pointer"
                            >
                              彻底移除
                            </button>
                          </div>
                        </div>
                      </div>
                      ))
                    )}
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* VIEW: CLIENT PLAYBACK INTERFACES & EXPORT CONFIG PANEL */}
          {activeTab === "export" && (
            <div className="space-y-8 animate-fade-in" id="tab_export_view">
              
              {/* Header metadata intro */}
              <div className="bg-emerald-50/40 border border-emerald-100 p-6 rounded-2xl space-y-2 text-xs text-emerald-900" id="export_header_info">
                <h4 className="font-bold flex items-center">
                  <ExternalLink className="w-4 h-4 mr-2" /> 生成第三方播放器调用的自定义动态 API
                </h4>
                <p className="leading-relaxed">
                  本系统支持将您管理的、测速完毕的最优直播资源无缝暴露给诸如 <b>PotPlayer, Kodi, 智能音箱 或是 Apple Perfect Player</b> 等第三方客户端使用。
                  以下您可以直接复制全局无阻碍播放路径，亦可通过下方的多维控制网格对接口行为进行精确定制（如：仅在局域网内只输出特定运营商并处于活跃状态的线路），定制后接口将实时按需过滤！
                </p>
                <div className="bg-amber-100/60 border border-amber-200 text-amber-900 px-3 py-2 rounded-xl flex items-center gap-2 text-[11px] font-medium mt-2">
                  <PowerOff className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>系统已自动排除已标记为<b>「停播」</b>的频道（共 {channels.filter(c => c.disabled).length} 个），确保生成的各类 M3U、TXT、JSON 及 EPG 接口仅包含正常播出的节目，停播频道仅供历史档案记录。</span>
                </div>
              </div>

              {/* API settings dynamic builder */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 flex flex-col justify-between" id="api_endpoints_list_card">
                  <div className="space-y-6">
                    {/* Export filter customization controls */}
                    <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-100 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                          <Sliders className="w-3.5 h-3.5 text-indigo-600" />
                          导出筛选参数配置
                        </h4>
                        <span className="text-[10px] text-slate-400">设置后下方链接将自动更新</span>
                      </div>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            线路可用性状态筛选
                          </label>
                          <select
                            value={exportParams.status}
                            onChange={(e) => setExportParams({ ...exportParams, status: e.target.value })}
                            className="w-full text-xs p-2 bg-white border border-slate-200 rounded-lg focus:border-indigo-500 focus:outline-none text-slate-800"
                          >
                            <option value="active">仅包含可用线路 (active - 默认)</option>
                            <option value="all">包含全部线路 (包含失效与未测试)</option>
                            <option value="unknown">仅包含未测试线路 (unknown)</option>
                            <option value="inactive">仅包含失效线路 (inactive)</option>
                          </select>
                        </div>
                        
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            单频道最多导出线路数限制
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="50"
                            placeholder="留空则不限制 (默认全部可用)"
                            value={exportParams.limit}
                            onChange={(e) => setExportParams({ ...exportParams, limit: e.target.value })}
                            className="w-full text-xs p-2 bg-white border border-slate-200 rounded-lg focus:border-indigo-500 focus:outline-none text-slate-800 placeholder-slate-400"
                          />
                        </div>
                      </div>
                    </div>

                    <h3 className="font-bold text-slate-800 text-sm">生成的专属播放和 EPG 链路</h3>
                    
                    {/* Live active dynamic preview params */}
                    {Object.values(exportParams).some(Boolean) && (
                      <div className="bg-emerald-50/60 p-2.5 rounded-lg border border-emerald-100 text-[10px] text-emerald-800 flex items-center gap-2">
                        <span className="font-bold shrink-0">当前过滤模式:</span>
                        <span>
                          {exportParams.status === "active" ? "🟢 仅高可用线路 (默认)" :
                           exportParams.status === "all" ? "🌐 包含全部线路" :
                           exportParams.status === "inactive" ? "🔴 仅失效线路" :
                           exportParams.status === "unknown" ? "⚪ 仅未测试线路" : "🟢 仅高可用线路"}
                          {exportParams.limit ? ` | 最多 ${exportParams.limit} 条/频道` : ""}
                        </span>
                      </div>
                    )}

                    {/* M3U Dynamic API Row */}
                    <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/50 space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-slate-800 flex items-center">
                          <CheckCircle className="w-4 h-4 mr-1.5 text-blue-500" /> Standard M3U Playlist API
                        </span>
                        <button 
                          onClick={(e) => downloadApiFile(`/api/export/m3u${getExportQueries()}`, "radio_channels.m3u", e)}
                          className="text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 font-bold text-[10px] bg-transparent border-none p-0 cursor-pointer"
                        >
                          立即下载文件 <Download className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="flex-1 bg-white border border-slate-150 p-2.5 rounded-xl font-mono text-[10px] text-slate-600 truncate">
                          {getFullHostUrl()}/api/export/m3u{getExportQueries()}
                        </span>
                        <button 
                          onClick={() => copyTextToClipboard(`${getFullHostUrl()}/api/export/m3u${getExportQueries()}`)}
                          className="bg-slate-900 hover:bg-slate-800 text-slate-50 p-2.5 rounded-xl transition flex-shrink-0 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-400">适配：Kodi, PotPlayer, Perfect Player 等全局播放器。</p>
                    </div>

                    {/* TVBox TXT Simple Text Playlist API Rows */}
                    <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/50 space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-slate-800 flex items-center">
                          <FileText className="w-4 h-4 mr-1.5 text-orange-500" /> TXT Format Config API
                        </span>
                        <button 
                          onClick={(e) => downloadApiFile(`/api/export/txt${getExportQueries()}`, "radio_custom.txt", e)}
                          className="text-orange-600 hover:text-orange-850 hover:underline flex items-center gap-1 font-bold text-[10px] bg-transparent border-none p-0 cursor-pointer"
                        >
                          下载 TXT 源文件 <Download className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="flex-1 bg-white border border-slate-150 p-2.5 rounded-xl font-mono text-[10px] text-slate-600 truncate">
                          {getFullHostUrl()}/api/export/txt{getExportQueries()}
                        </span>
                        <button 
                          onClick={() => copyTextToClipboard(`${getFullHostUrl()}/api/export/txt${getExportQueries()}`)}
                          className="bg-slate-900 hover:bg-slate-800 text-slate-50 p-2.5 rounded-xl transition flex-shrink-0 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-400">适配：各类 车载电台等客户端，直接通过短连接或源调取。</p>
                    </div>

                    {/* XMLTV XML EPG Timeline Guide row info */}
                    <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/50 space-y-4">
                      {/* Original XML */}
                      <div className="space-y-2">
                        <div className="flex justify-between items-center text-xs">
                          <span className="font-bold text-slate-800 flex items-center">
                            <Calendar className="w-4 h-4 mr-1.5 text-violet-500" /> XMLTV EPG (Electronic Program Guide) Feed
                          </span>
                          <button 
                            onClick={(e) => downloadApiFile("/api/export/epg.xml", "epg.xml", e)}
                            className="text-violet-600 hover:text-violet-800 hover:underline flex items-center gap-1 font-bold text-[10px] bg-transparent border-none p-0 cursor-pointer"
                          >
                            下载原始 XML 文档 <Download className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="flex-1 bg-white border border-slate-150 p-2.5 rounded-xl font-mono text-[10px] text-slate-600 truncate">
                            {getFullHostUrl()}/api/export/epg.xml
                          </span>
                          <button 
                            onClick={() => copyTextToClipboard(`${getFullHostUrl()}/api/export/epg.xml`)}
                            className="bg-slate-900 hover:bg-slate-800 text-slate-50 p-2.5 rounded-xl transition flex-shrink-0 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* GZ version */}
                      <div className="space-y-2 border-t border-slate-100 pt-3">
                        <div className="flex justify-between items-center text-xs">
                          <span className="font-bold text-slate-800 flex items-center">
                            <Calendar className="w-4 h-4 mr-1.5 text-violet-500" /> XMLTV EPG Gzip 压缩源 (.xml.gz 极速反馈)
                          </span>
                          <button 
                            onClick={(e) => downloadApiFile("/api/export/epg.xml.gz", "epg.xml.gz", e)}
                            className="text-violet-600 hover:text-violet-800 hover:underline flex items-center gap-1 font-bold text-[10px] bg-transparent border-none p-0 cursor-pointer"
                          >
                            下载 EPG.xml.gz <Download className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="flex-1 bg-white border border-slate-150 p-2.5 rounded-xl font-mono text-[10px] text-slate-600 truncate">
                            {getFullHostUrl()}/api/export/epg.xml.gz
                          </span>
                          <button 
                            onClick={() => copyTextToClipboard(`${getFullHostUrl()}/api/export/epg.xml.gz`)}
                            className="bg-slate-900 hover:bg-slate-800 text-slate-50 p-2.5 rounded-xl transition flex-shrink-0 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="text-[10px] text-slate-400">输出完全遵循 xmltv 国际通用规范，支持 Gzip 高级压缩，电台频道 EPG epgId 动态对应，供您的播放器自动拉取显示精确时间轴海报日程。</p>
                    </div>

                    {/* Full Radio Channels JSON API row */}
                    <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/50 space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-slate-800 flex items-center">
                          <Database className="w-4 h-4 mr-1.5 text-emerald-600" /> 全量电台数据 JSON 接口 (radio.json)
                        </span>
                        <button 
                          onClick={(e) => downloadApiFile("/api/export/radio.json", "radio.json", e)}
                          className="text-emerald-600 hover:text-emerald-800 hover:underline flex items-center gap-1 font-bold text-[10px] bg-transparent border-none p-0 cursor-pointer"
                        >
                          下载完整 JSON 文件 <Download className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="flex-1 bg-white border border-slate-150 p-2.5 rounded-xl font-mono text-[10px] text-slate-600 truncate">
                          {getFullHostUrl()}/api/export/radio.json
                        </span>
                        <button 
                          onClick={() => copyTextToClipboard(`${getFullHostUrl()}/api/export/radio.json`)}
                          className="bg-slate-900 hover:bg-slate-800 text-slate-50 p-2.5 rounded-xl transition flex-shrink-0 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-400">适配：第三方聚合前端、外部导航站点集成、全网电台数据归档与自动化爬虫二次消费。</p>
                    </div>

                  </div>
                </div>

                {/* Public API Endpoints Documentation */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-6 animate-fade-in" id="public_api_doc_card">
                  <div className="border-b border-slate-100 pb-4">
                    <h3 className="font-bold text-slate-800 text-sm flex items-center">
                      <Database className="w-4 h-4 mr-1.5 text-indigo-600" />
                      开放 API 接口文档
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      系统提供了一套完整的开放 JSON API 接口，方便集成到外部导航、前端应用或第三方自动化脚本中。
                    </p>
                  </div>

                  {/* Doc navigation tabs */}
                  <div className="flex border-b border-slate-100 text-xs">
                    <button
                      onClick={() => setApiDocTab("channels")}
                      className={`pb-2.5 px-4 font-bold border-b-2 -mb-[1px] transition ${
                        apiDocTab === "channels"
                          ? "border-indigo-600 text-indigo-600"
                          : "border-transparent text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      获取频道列表 (/api/public/channels)
                    </button>
                    <button
                      onClick={() => setApiDocTab("sources")}
                      className={`pb-2.5 px-4 font-bold border-b-2 -mb-[1px] transition ${
                        apiDocTab === "sources"
                          ? "border-indigo-600 text-indigo-600"
                          : "border-transparent text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      获取播放线路 (/api/public/channels/:id/sources)
                    </button>
                  </div>

                  {/* Doc content */}
                  {apiDocTab === "channels" ? (
                    <div className="space-y-4 text-xs">
                      <div>
                        <span className="inline-block bg-emerald-50 text-emerald-700 font-bold px-2.5 py-1 rounded-md text-[10px] font-mono mr-2">GET</span>
                        <span className="font-mono font-bold text-slate-700">/api/public/channels</span>
                      </div>

                      <p className="text-slate-600 leading-relaxed text-[11px]">
                        支持分页、关键字模糊查询、分类、标签/分组、地域等进行高维交叉筛选，获取系统的电台频道清单。
                      </p>

                      {/* Query parameters table */}
                      <div className="border border-slate-100 rounded-xl overflow-x-auto no-scrollbar">
                        <table className="w-full min-w-[500px] text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50/75 text-[10px] text-slate-500 font-bold border-b border-slate-100">
                              <th className="p-3">参数名</th>
                              <th className="p-3">类型</th>
                              <th className="p-3">必填</th>
                              <th className="p-3">说明</th>
                              <th className="p-3">示例</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-[11px] text-slate-600 font-sans">
                            <tr>
                              <td className="p-3 font-mono font-medium text-slate-800">page</td>
                              <td className="p-3 font-mono text-slate-400">number</td>
                              <td className="p-3">否</td>
                              <td className="p-3">页码，默认为 1</td>
                              <td className="p-3 font-mono">1</td>
                            </tr>
                            <tr>
                              <td className="p-3 font-mono font-medium text-slate-800">pageSize</td>
                              <td className="p-3 font-mono text-slate-400">number</td>
                              <td className="p-3">否</td>
                              <td className="p-3">每页条数，最大 100，默认 20</td>
                              <td className="p-3 font-mono">20</td>
                            </tr>
                            <tr>
                              <td className="p-3 font-mono font-medium text-slate-800">keyword</td>
                              <td className="p-3 font-mono text-slate-400">string</td>
                              <td className="p-3">否</td>
                              <td className="p-3">频道名或别名模糊匹配</td>
                              <td className="p-3 font-mono">音乐</td>
                            </tr>
                            <tr>
                              <td className="p-3 font-mono font-medium text-slate-800">tagId</td>
                              <td className="p-3 font-mono text-slate-400">string</td>
                              <td className="p-3">否</td>
                              <td className="p-3">标签/分类分组 UUID</td>
                              <td className="p-3 font-mono">abc-123</td>
                            </tr>
                            <tr>
                              <td className="p-3 font-mono font-medium text-slate-800">tagName</td>
                              <td className="p-3 font-mono text-slate-400">string</td>
                              <td className="p-3">否</td>
                              <td className="p-3">标签/分组名称模糊匹配</td>
                              <td className="p-3 font-mono">国家台</td>
                            </tr>
                            <tr>
                              <td className="p-3 font-mono font-medium text-slate-800">province</td>
                              <td className="p-3 font-mono text-slate-400">string</td>
                              <td className="p-3">否</td>
                              <td className="p-3">省份筛选</td>
                              <td className="p-3 font-mono">北京</td>
                            </tr>
                            <tr>
                              <td className="p-3 font-mono font-medium text-slate-800">city</td>
                              <td className="p-3 font-mono text-slate-400">string</td>
                              <td className="p-3">否</td>
                              <td className="p-3">城市筛选</td>
                              <td className="p-3 font-mono">朝阳</td>
                            </tr>
                            <tr>
                              <td className="p-3 font-mono font-medium text-slate-800">category</td>
                              <td className="p-3 font-mono text-slate-400">string</td>
                              <td className="p-3">否</td>
                              <td className="p-3">类型分类筛选</td>
                              <td className="p-3 font-mono">资讯</td>
                            </tr>
                            <tr>
                              <td className="p-3 font-mono font-medium text-slate-800">status</td>
                              <td className="p-3 font-mono text-slate-400">string</td>
                              <td className="p-3">否</td>
                              <td className="p-3">直播源状态筛选 (active/inactive)</td>
                              <td className="p-3 font-mono">active</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      {/* Example Call */}
                      <div className="space-y-2">
                        <span className="font-bold text-slate-700 block">请求示例：</span>
                        <div className="flex items-center gap-2">
                          <span className="flex-1 bg-slate-50 border border-slate-150 p-2.5 rounded-xl font-mono text-[10px] text-slate-600 truncate">
                            {getFullHostUrl()}/api/public/channels?page=1&pageSize=2&keyword=音乐
                          </span>
                          <button 
                            onClick={() => {
                              copyTextToClipboard(`${getFullHostUrl()}/api/public/channels?page=1&pageSize=2&keyword=音乐`);
                              showFeedback("success", "已复制请求示例 URL");
                            }}
                            className="bg-slate-900 hover:bg-slate-800 text-slate-50 p-2.5 rounded-xl transition flex-shrink-0 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Example Response JSON */}
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-slate-700">响应示例 (JSON)：</span>
                          <button 
                            onClick={() => {
                              copyTextToClipboard(JSON.stringify({
    "success": true,
    "page": 1,
    "pageSize": 2,
    "total": 12,
    "totalPages": 6,
    "data": [
      {
        "id": "qingting-1002",
        "name": "CNR 中国之声",
        "logo": "https://img.qingting.fm/1002.png",
        "tagIds": ["national-tag-id"],
        "alias": ["中央人民广播电台"],
        "epgId": "cnr_1",
        "description": "中国国家广播电台主频率",
        "province": "北京",
        "city": "",
        "category": "新闻资讯",
        "frequency": "FM 106.1",
        "gain": 1.2,
        "sourcesCount": 2
      }
    ]
  }, null, 2));
                              showFeedback("success", "已复制响应 JSON 示例");
                            }}
                            className="text-indigo-600 hover:text-indigo-800 text-[10px] font-bold flex items-center gap-1 bg-transparent border-none p-0 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" /> 复制 JSON
                          </button>
                        </div>
                        <pre className="p-4 bg-slate-950 text-slate-100 rounded-xl font-mono text-[10px] leading-relaxed overflow-x-auto max-h-64">
{`{
  "success": true,
  "page": 1,
  "pageSize": 2,
  "total": 12,
  "totalPages": 6,
  "data": [
    {
      "id": "qingting-1002",
      "name": "CNR 中国之声",
      "logo": "https://img.qingting.fm/1002.png",
      "tagIds": ["national-tag-id"],
      "alias": ["中央人民广播电台"],
      "epgId": "cnr_1",
      "description": "中国国家广播电台主频率",
      "province": "北京",
      "city": "",
      "category": "新闻资讯",
      "frequency": "FM 106.1",
      "gain": 1.2,
      "sourcesCount": 2
    }
  ]
}`}
                        </pre>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4 text-xs">
                      <div>
                        <span className="inline-block bg-emerald-50 text-emerald-700 font-bold px-2.5 py-1 rounded-md text-[10px] font-mono mr-2">GET</span>
                        <span className="font-mono font-bold text-slate-700">/api/public/channels/:id/sources</span>
                      </div>

                      <p className="text-slate-600 leading-relaxed text-[11px]">
                        根据电台频道 UUID/ID 获取其绑定的具体播放线路及其实时状态、响应延迟等元数据。
                      </p>

                      {/* Query parameters table */}
                      <div className="border border-slate-100 rounded-xl overflow-x-auto no-scrollbar">
                        <table className="w-full min-w-[500px] text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50/75 text-[10px] text-slate-500 font-bold border-b border-slate-100">
                              <th className="p-3">参数名</th>
                              <th className="p-3">类型</th>
                              <th className="p-3">位置</th>
                              <th className="p-3">必填</th>
                              <th className="p-3">说明</th>
                              <th className="p-3">示例</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-[11px] text-slate-600 font-sans">
                            <tr>
                              <td className="p-3 font-mono font-medium text-slate-800">id</td>
                              <td className="p-3 font-mono text-slate-400">string</td>
                              <td className="p-3">Path</td>
                              <td className="p-3">是</td>
                              <td className="p-3">频道的唯一标识符</td>
                              <td className="p-3 font-mono">qingting-1002</td>
                            </tr>
                            <tr>
                              <td className="p-3 font-mono font-medium text-slate-800">status</td>
                              <td className="p-3 font-mono text-slate-400">string</td>
                              <td className="p-3">Query</td>
                              <td className="p-3">否</td>
                              <td className="p-3">线路状态 (active/inactive)</td>
                              <td className="p-3 font-mono">active</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      {/* Example Call */}
                      <div className="space-y-2">
                        <span className="font-bold text-slate-700 block">请求示例：</span>
                        <div className="flex items-center gap-2">
                          <span className="flex-1 bg-slate-50 border border-slate-150 p-2.5 rounded-xl font-mono text-[10px] text-slate-600 truncate">
                            {getFullHostUrl()}/api/public/channels/qingting-1002/sources?status=active
                          </span>
                          <button 
                            onClick={() => {
                              copyTextToClipboard(`${getFullHostUrl()}/api/public/channels/qingting-1002/sources?status=active`);
                              showFeedback("success", "已复制请求示例 URL");
                            }}
                            className="bg-slate-900 hover:bg-slate-800 text-slate-50 p-2.5 rounded-xl transition flex-shrink-0 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Example Response JSON */}
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-slate-700">响应示例 (JSON)：</span>
                          <button 
                            onClick={() => {
                              copyTextToClipboard(JSON.stringify({
    "success": true,
    "channelId": "qingting-1002",
    "channelName": "CNR 中国之声",
    "sources": [
      {
        "id": "source-1",
        "url": "https://lhttp.qingting.fm/live/1002/64k.mp3",
        "status": "active",
        "latency": 45,
        "lastChecked": "2026-07-07T10:00:00.000Z"
      }
    ]
  }, null, 2));
                              showFeedback("success", "已复制响应 JSON 示例");
                            }}
                            className="text-indigo-600 hover:text-indigo-800 text-[10px] font-bold flex items-center gap-1 bg-transparent border-none p-0 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" /> 复制 JSON
                          </button>
                        </div>
                        <pre className="p-4 bg-slate-950 text-slate-100 rounded-xl font-mono text-[10px] leading-relaxed overflow-x-auto max-h-64">
{`{
  "success": true,
  "channelId": "qingting-1002",
  "channelName": "CNR 中国之声",
  "sources": [
    {
      "id": "source-1",
      "url": "https://lhttp.qingting.fm/live/1002/64k.mp3",
      "status": "active",
      "latency": 45,
      "lastChecked": "2026-07-07T10:00:00.000Z"
    }
  ]
}`}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>

              </div>
          )}
          {/* VIEW: EPG MANAGEMENT & COLLOCATION */}
          {activeTab === "epg" && (
            <div className="space-y-8 animate-fade-in" id="tab_epg_view">
              
              {/* Header card explaining output and giving copyable output url */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl text-white space-y-4" id="epg_header_info">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div className="space-y-1">
                    <h4 className="font-bold text-sm flex items-center text-blue-400">
                      <Calendar className="w-4 h-4 mr-2" /> EPG 节目单智能同步与全网整合合并服务
                    </h4>
                    <p className="text-xs text-slate-400 max-w-2xl">
                      您可以添加多个外部 XMLTV/EPG 节目单来源。系统将自动批量拉取并将其解析为本地高速 JSON 缓存。在导出或查看 EPG 时，系统将会根据您频道的 EPG 标识符 (epgId) 智能交叉匹配、合并并合成最终独一无二的高速 EPG Feeds。
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      onClick={async () => {
                        setIsSyncingQtfmEpg(true);
                        try {
                          const res = await fetch("/api/epg/sync-qtfm", { method: "POST" });
                          if (res.ok) {
                            const data = await res.json();
                            showFeedback("success", data.message || "蜻蜓FM EPG 同步完成");
                          } else {
                            showFeedback("error", "蜻蜓FM EPG 同步失败");
                          }
                        } catch (err) {
                          showFeedback("error", "网络请求异常");
                        } finally {
                          setIsSyncingQtfmEpg(false);
                        }
                      }}
                      disabled={isSyncingQtfmEpg}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800 rounded-xl text-xs font-bold transition cursor-pointer text-white"
                    >
                      {isSyncingQtfmEpg ? (
                        <>
                          <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                          <span>同步蜻蜓FM...</span>
                        </>
                      ) : (
                        <>
                          <Radio className="w-3.5 h-3.5" />
                          <span>同步 蜻蜓FM EPG</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={async () => {
                        setIsImportingQtfm(true);
                        try {
                          const res = await fetch("/api/channels/import-qtfm", { method: "POST" });
                          if (res.ok) {
                            const data = await res.json();
                            showFeedback("success", data.message || "基础电台数据导入成功");
                            fetchData();
                          } else {
                            showFeedback("error", "导入蜻蜓FM数据失败");
                          }
                        } catch (err) {
                          showFeedback("error", "网络请求异常");
                        } finally {
                          setIsImportingQtfm(false);
                        }
                      }}
                      disabled={isImportingQtfm}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      {isImportingQtfm ? (
                        <span>导入中...</span>
                      ) : (
                        <span>导入 蜻蜓FM 基础电台</span>
                      )}
                    </button>

                    <button
                      onClick={handleImportRadioCn}
                      disabled={isImportingRadioCn}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 bg-indigo-900/80 hover:bg-indigo-800 text-indigo-100 border border-indigo-700 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      {isImportingRadioCn ? (
                        <span>导入中...</span>
                      ) : (
                        <span>导入 Radio CN (云听) 电台列表</span>
                      )}
                    </button>

                    <button
                      onClick={async () => {
                        setIsSyncingAllEpg(true);
                        try {
                          const res = await fetch("/api/epg-sources/sync-all", { method: "POST" });
                          if (res.ok) {
                            const data = await res.json();
                            showFeedback("success", `合并成功！共对 ${data.count} 个源进行解析，其中 ${data.successCount} 个成功。`);
                            fetchEpgSources();
                          }
                        } catch (err) {
                          showFeedback("error", "一键拉取合并失败");
                        } finally {
                          setIsSyncingAllEpg(false);
                        }
                      }}
                      disabled={isSyncingAllEpg}
                      className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800/80 disabled:text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer text-white"
                    >
                      {isSyncingAllEpg ? (
                        <>
                          <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                          <span>正在拉取外部源并合并...</span>
                        </>
                      ) : (
                        <>
                          <Zap className="w-3.5 h-3.5" />
                          <span>一键同步 XMLTV 外部源</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-500 font-mono uppercase tracking-wider">整合输出 XMLTV EPG 接口</span>
                      <p className="text-xs font-mono text-emerald-400 truncate">{getFullHostUrl()}/api/export/epg.xml</p>
                      <button
                        onClick={() => {
                          copyTextToClipboard(`${getFullHostUrl()}/api/export/epg.xml`);
                          showFeedback("success", "已复制 EPG 输出接口链接");
                        }}
                        className="mt-1 text-[10px] text-blue-400 hover:text-blue-300 hover:underline font-bold bg-transparent border-0 p-0 text-left outline-none cursor-pointer"
                      >
                        复制最终聚合 EPG 链接 ❯
                      </button>
                    </div>

                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-500 font-mono uppercase tracking-wider">整合输出 XMLTV EPG.XML.GZ 压缩接口</span>
                      <p className="text-xs font-mono text-emerald-400 truncate">{getFullHostUrl()}/api/export/epg.xml.gz</p>
                      <button
                        onClick={() => {
                          copyTextToClipboard(`${getFullHostUrl()}/api/export/epg.xml.gz`);
                          showFeedback("success", "已复制 Gzip 压缩 EPG 链接");
                        }}
                        className="mt-1 text-[10px] text-blue-400 hover:text-blue-300 hover:underline font-bold bg-transparent border-0 p-0 text-left outline-none cursor-pointer"
                      >
                        复制 Gzip 压缩 EPG 链接 ❯
                      </button>
                    </div>

                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-500 font-mono uppercase tracking-wider">电台数据 JSON 输出接口</span>
                      <p className="text-xs font-mono text-emerald-400 truncate">{getFullHostUrl()}/api/export/radio.json</p>
                      <button
                        onClick={() => {
                          copyTextToClipboard(`${getFullHostUrl()}/api/export/radio.json`);
                          showFeedback("success", "已复制电台数据输出接口链接");
                        }}
                        className="mt-1 text-[10px] text-emerald-400 hover:text-emerald-300 hover:underline font-bold bg-transparent border-0 p-0 text-left outline-none cursor-pointer"
                      >
                        复制电台 JSON 接口链接 ❯
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Source list management */}
              <div className="space-y-4">
                <div className="flex justify-between items-center bg-slate-50/85 p-4 rounded-xl border border-slate-100">
                  <div>
                    <h3 className="text-xs font-bold text-slate-700">EPG 节目单来源配置列表 ({epgSources.length})</h3>
                    <p className="text-[10px] text-slate-400 mt-0.5">激活的 EPG 会在执行后台/手动同步时自动拉取。系统根据频道 EPG ID 自动匹配它们。</p>
                  </div>
                  <button
                    onClick={() => {
                      setEpgForm({ id: "", name: "", url: "", active: true });
                      setIsEpgFormOpen(true);
                    }}
                    className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                  >
                    添加外部 EPG 来源
                  </button>
                </div>

                {isEpgLoading ? (
                  <div className="flex flex-col items-center justify-center py-12 gap-2 text-xs text-slate-400 bg-slate-50 border border-slate-100 rounded-xl">
                    <span className="w-6 h-6 border-2 border-slate-200 border-t-slate-500 rounded-full animate-spin"></span>
                    <span>正在加载 EPG 数据列表...</span>
                  </div>
                ) : epgSources.length === 0 ? (
                  <div className="text-center py-12 text-xs text-slate-400 bg-slate-50/50 border border-slate-100 border-dashed rounded-xl">
                    当前暂未配置任何外部 EPG 来源。
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {epgSources.map((source) => (
                      <div key={source.id} className="bg-white border border-slate-200/80 rounded-2xl p-5 hover:border-slate-300 text-xs flex flex-col justify-between space-y-4 shadow-sm relative">
                        <div className="space-y-2">
                          <div className="flex justify-between items-start gap-2">
                            <div className="space-y-1">
                              <span className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                                {source.name}
                                {!source.active && (
                                  <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-md font-medium">已禁用</span>
                                )}
                              </span>
                              <p className="text-[10px] font-mono text-slate-400 break-all">{source.url}</p>
                            </div>

                            {/* Toggle switch directly */}
                            <button
                              onClick={async () => {
                                try {
                                  const res = await fetch(`/api/epg-sources/${source.id}`, {
                                    method: "PUT",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ active: !source.active }),
                                  });
                                  if (res.ok) {
                                    fetchEpgSources();
                                  }
                                } catch (_) {}
                              }}
                              className={`w-9 h-5 rounded-full p-0.5 transition-colors cursor-pointer ${source.active ? "bg-blue-600" : "bg-slate-200"}`}
                            >
                              <div className={`bg-white w-4 h-4 rounded-full shadow-sm transform transition-transform duration-200 ${source.active ? "translate-x-4" : "translate-x-0"}`} />
                            </button>
                          </div>

                          {/* Last synced status */}
                          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                            <div className="flex items-center gap-1.5">
                              <span className={`w-2 h-2 rounded-full ${
                                source.status === "success" ? "bg-emerald-500" :
                                source.status === "failed" ? "bg-rose-500" : "bg-amber-400"
                              }`} />
                              <span className="font-bold text-slate-700">
                                {source.status === "success" ? "同步成功" :
                                 source.status === "failed" ? "同步失败" : "尚未拉取同步"}
                              </span>
                            </div>
                            {source.message && <p className="text-[10px] text-slate-500 leading-normal">{source.message}</p>}
                            {source.lastSynced && (
                              <p className="text-[9px] text-slate-400 font-mono">上次运行: {new Date(source.lastSynced).toLocaleString()}</p>
                            )}
                          </div>
                        </div>

                        <div className="flex justify-between items-center pt-2 border-t border-slate-100 gap-2">
                          <div className="flex gap-1">
                            <button
                              onClick={() => {
                                setEpgForm({ id: source.id, name: source.name, url: source.url, active: source.active });
                                setIsEpgFormOpen(true);
                              }}
                              className="px-2.5 py-1.5 text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 text-[10px] font-bold rounded-lg cursor-pointer transition"
                            >
                              编辑配置
                            </button>
                            <button
                              onClick={async () => {
                                if (window.confirm("确定删除该 EPG 源及对应缓存吗？")) {
                                  try {
                                    const res = await fetch(`/api/epg-sources/${source.id}`, { method: "DELETE" });
                                    if (res.ok) {
                                      showFeedback("success", "删除 EPG 来源成功");
                                      fetchEpgSources();
                                    }
                                  } catch (_) {
                                    showFeedback("error", "删除失败");
                                  }
                                }
                              }}
                              className="px-2.5 py-1.5 text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 text-[10px] font-bold rounded-lg cursor-pointer transition"
                            >
                              删除源
                            </button>
                          </div>

                          <button
                            onClick={async () => {
                              setSyncingEpgId(source.id);
                              try {
                                const res = await fetch(`/api/epg-sources/${source.id}/sync`, { method: "POST" });
                                if (res.ok) {
                                  const data = await res.json();
                                  if (data.success) {
                                    showFeedback("success", "EPG 数据拉取并缓存成功！");
                                  } else {
                                    showFeedback("error", `同步失败: ${data.source.message || "未知原因"}`);
                                  }
                                  fetchEpgSources();
                                }
                              } catch (err) {
                                showFeedback("error", "外部网络异常或XML数据源不匹配");
                              } finally {
                                setSyncingEpgId(null);
                              }
                            }}
                            disabled={syncingEpgId === source.id}
                            className="px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 disabled:bg-slate-100 disabled:text-slate-400 text-[10px] font-bold rounded-lg flex items-center gap-1.5 transition cursor-pointer"
                          >
                            {syncingEpgId === source.id ? (
                              <>
                                <span className="w-2.5 h-2.5 border-2 border-blue-600/30 border-t-blue-600 rounded-full animate-spin"></span>
                                <span>同步中...</span>
                              </>
                            ) : (
                              <>
                                <UploadCloud className="w-3 h-3" />
                                <span>立即全量拉取同步</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Form Modal for Add/Edit */}
              {isEpgFormOpen && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in" id="epg_modal_overlay">
                  <div className="bg-white rounded-3xl w-full max-w-lg p-6 shadow-2xl relative border border-slate-100 space-y-5 animate-slide-up" id="epg_modal_box">
                    <div className="flex justify-between items-start pb-3 border-b border-slate-100">
                      <div>
                        <h3 className="font-bold text-slate-800 text-sm">{epgForm.id ? "编辑 EPG 来源" : "添加外部 EPG 节目单来源"}</h3>
                        <p className="text-[10px] text-slate-400 mt-0.5">节目单应当是符合 .xml 格式且内嵌 &lt;tv&gt; 的 XMLTV 文件</p>
                      </div>
                      <button
                        onClick={() => setIsEpgFormOpen(false)}
                        className="text-slate-400 hover:text-slate-600 text-lg cursor-pointer"
                      >
                        &times;
                      </button>
                    </div>

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!epgForm.name || !epgForm.url) return;
                        setIsEpgLoading(true);
                        try {
                          const urlStr = epgForm.id ? `/api/epg-sources/${epgForm.id}` : "/api/epg-sources";
                          const method = epgForm.id ? "PUT" : "POST";
                          const res = await fetch(urlStr, {
                            method,
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify(epgForm),
                          });
                          if (res.ok) {
                            showFeedback("success", epgForm.id ? "更新成功" : "添加成功");
                            setIsEpgFormOpen(false);
                            fetchEpgSources();
                          } else {
                            const errData = await res.json();
                            showFeedback("error", errData.error || "操作失败");
                          }
                        } catch (_) {
                          showFeedback("error", "网络连接失败");
                        } finally {
                          setIsEpgLoading(false);
                        }
                      }}
                      className="space-y-4 text-xs"
                    >
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">EPG 源名称 <span className="text-rose-500">*</span></label>
                        <input
                          type="text"
                          required
                          value={epgForm.name}
                          onChange={(e) => setEpgForm({ ...epgForm, name: e.target.value })}
                          placeholder="例如: 51zmt 电台频道指南"
                          className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">XML 节目源 URL <span className="text-rose-500">*</span></label>
                        <input
                          type="url"
                          required
                          value={epgForm.url}
                          onChange={(e) => setEpgForm({ ...epgForm, url: e.target.value })}
                          placeholder="http://epg.51zmt.top:12182/xml/chinas.xml"
                          className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-blue-500"
                        />
                      </div>

                      <div className="flex items-center gap-2 pt-2">
                        <input
                          type="checkbox"
                          id="epg_active_cb"
                          checked={epgForm.active}
                          onChange={(e) => setEpgForm({ ...epgForm, active: e.target.checked })}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        <label htmlFor="epg_active_cb" className="font-bold text-slate-600 cursor-pointer text-[11px]">激活此 EPG，并列入全局自动化拉取和交叉编译范畴</label>
                      </div>

                      <div className="pt-4 border-t border-slate-100 flex justify-end gap-2.5">
                        <button
                          type="button"
                          onClick={() => setIsEpgFormOpen(false)}
                          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-xl cursor-pointer transition"
                        >
                          取消
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl cursor-pointer transition"
                        >
                          确认保存
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* VIEW: SYSTEM BACKUP & RESTORE MANAGEMENT */}
          
          {activeTab === "cron" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 flex flex-col h-full">
                  <div className="mb-6 flex items-center justify-between">
                    <div>
                      <h2 className="text-xl font-bold text-slate-800 tracking-tight flex items-center">
                        <Clock className="w-5 h-5 mr-2 text-indigo-500" />
                        定时任务列表
                      </h2>
                      <p className="text-sm text-slate-500 mt-1">系统内置自动化任务，支持按时间间隔执行</p>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-3">
                    {cronJobs.map((job) => (
                      <div 
                        key={job.id} 
                        onClick={() => setSelectedCronJob(job)}
                        className={`p-4 rounded-xl border transition-colors cursor-pointer flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 ${selectedCronJob?.id === job.id ? 'border-indigo-400 bg-indigo-50/20' : 'border-slate-100 hover:border-slate-300'}`}
                      >
                        <div className="flex items-start gap-4">
                          <div className={`p-2.5 rounded-lg ${job.active ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}>
                            <Clock className="w-5 h-5" />
                          </div>
                          <div>
                            <h3 className="font-bold text-slate-800 flex items-center gap-2">
                              {job.name}
                              {job.active === 1 ? (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase">激活</span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-black uppercase">未激活</span>
                              )}
                            </h3>
                            <p className="text-xs font-medium text-slate-500 mt-1">
                              开始时间: {job.startTime || "未设置"} | 间隔: {job.intervalMinutes || 0} 分钟
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              下次执行: {job.nextRun ? new Date(job.nextRun).toLocaleString() : "未知"}
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2 w-full md:w-auto">
                          <button 
                            onClick={(e) => { e.stopPropagation(); runCronJobManual(job.id); }}
                            className="px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 font-semibold text-xs rounded-lg transition-colors"
                          >
                            立即执行
                          </button>
                        </div>
                      </div>
                    ))}
                    
                    {cronJobs.length === 0 && (
                      <div className="text-center py-12 text-slate-400 text-sm">暂无定时任务数据</div>
                    )}
                  </div>
                </div>

                <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 flex flex-col h-full">
                  {selectedCronJob ? (
                    <>
                      <div className="mb-6">
                        <h2 className="text-xl font-bold text-slate-800 tracking-tight flex items-center">
                          <Settings2 className="w-5 h-5 mr-2 text-indigo-500" />
                          配置任务: {selectedCronJob.name}
                        </h2>
                      </div>
                      
                      <div className="space-y-4 mb-8 bg-slate-50 p-5 rounded-2xl border border-slate-100">
                        <div>
                          <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wide">是否启用定时执行</label>
                          <label className="flex items-center cursor-pointer relative">
                            <input type="checkbox" className="sr-only peer" checked={selectedCronJob.active === 1} onChange={(e) => updateCronJob({...selectedCronJob, active: e.target.checked ? 1 : 0})} />
                            <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                            <span className="ml-3 text-sm font-semibold text-slate-700">{selectedCronJob.active === 1 ? "已启用" : "已禁用"}</span>
                          </label>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wide">初始每天开始时间 (HH:MM)</label>
                          <input 
                            type="time" 
                            value={selectedCronJob.startTime || ""}
                            onChange={(e) => updateCronJob({...selectedCronJob, startTime: e.target.value})}
                            className="w-full bg-white border border-slate-200 text-slate-900 text-sm rounded-xl focus:ring-indigo-500 focus:border-indigo-500 block p-2.5 font-medium shadow-sm transition-all"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wide">重复间隔 (分钟)</label>
                          <input 
                            type="number" 
                            min="0"
                            value={selectedCronJob.intervalMinutes || 0}
                            onChange={(e) => updateCronJob({...selectedCronJob, intervalMinutes: parseInt(e.target.value) || 0})}
                            className="w-full bg-white border border-slate-200 text-slate-900 text-sm rounded-xl focus:ring-indigo-500 focus:border-indigo-500 block p-2.5 font-medium shadow-sm transition-all"
                          />
                          <p className="text-[10px] text-slate-400 mt-1">例如: 1440 为每天一次，720 为每天两次。</p>
                        </div>
                      </div>

                      <div className="mb-4">
                        <h3 className="text-sm font-bold text-slate-800">执行历史记录 (最近 20 条)</h3>
                      </div>
                      
                      <div className="flex-1 overflow-y-auto space-y-2 max-h-60">
                        {cronLogs.map((log) => (
                          <div key={log.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex justify-between items-start gap-3">
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                {log.status === "success" ? (
                                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-700 text-[9px] font-black uppercase">成功</span>
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded-md bg-red-100 text-red-700 text-[9px] font-black uppercase">失败</span>
                                )}
                                <span className="text-xs font-bold text-slate-600">{new Date(log.runAt).toLocaleString()}</span>
                              </div>
                              <p className="text-xs text-slate-500 font-medium break-all">{log.message}</p>
                            </div>
                          </div>
                        ))}
                        {cronLogs.length === 0 && (
                          <div className="text-center py-8 text-slate-400 text-xs font-medium">暂无运行日志</div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="flex-1 flex items-center justify-center text-slate-400 text-sm font-medium">
                      请在左侧选择一个定时任务查看详情
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
          {activeTab === "backup" && (

            <div className="space-y-8 animate-fade-in" id="tab_backup_view">
              
              {/* Header metadata intro */}
              <div className="bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-purple-50/60 border border-blue-100/80 p-6 rounded-2xl space-y-3 text-xs text-slate-700 shadow-xs" id="backup_header_info">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h4 className="font-bold flex items-center text-sm text-blue-950">
                    <Shield className="w-5 h-5 mr-2 text-blue-600 shrink-0" /> 全量系统备份与 Gzip 压缩灾备恢复中心
                  </h4>
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-indigo-100/80 text-indigo-700 border border-indigo-200">
                    内置 Gzip 压缩引擎 • 节省 80%~90% 存储
                  </span>
                </div>
                <p className="leading-relaxed text-slate-600">
                  本模块提供物理级快照备份、支持 <b>Gzip 高倍率数据压缩 (.json.gz)</b> 与标准 JSON 格式。
                  在执行任何历史版本还原或外部导入时，系统均会自动留存<b>应急压缩防丢包</b>，确保数据资产万无一失。
                </p>

                {/* Storage & Backup Summary Stats */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  <div className="bg-white/80 backdrop-blur-xs p-3 rounded-xl border border-blue-100/60">
                    <div className="text-[10px] font-semibold text-slate-400">备份快照总数</div>
                    <div className="text-base font-bold text-slate-800 font-mono mt-0.5">{backups.length} <span className="text-[10px] font-normal text-slate-500">份</span></div>
                  </div>
                  <div className="bg-white/80 backdrop-blur-xs p-3 rounded-xl border border-blue-100/60">
                    <div className="text-[10px] font-semibold text-slate-400">磁盘存储占用</div>
                    <div className="text-base font-bold text-blue-700 font-mono mt-0.5">
                      {(() => {
                        const totalBytes = backups.reduce((sum, b) => sum + (b.size || 0), 0);
                        return totalBytes < 1024 * 1024 
                          ? `${(totalBytes / 1024).toFixed(1)} KB` 
                          : `${(totalBytes / (1024 * 1024)).toFixed(2)} MB`;
                      })()}
                    </div>
                  </div>
                  <div className="bg-white/80 backdrop-blur-xs p-3 rounded-xl border border-blue-100/60">
                    <div className="text-[10px] font-semibold text-slate-400">压缩节省空间</div>
                    <div className="text-base font-bold text-emerald-600 font-mono mt-0.5">
                      {(() => {
                        const rawTotal = backups.reduce((sum, b) => sum + (b.uncompressedSize || b.size || 0), 0);
                        const actualTotal = backups.reduce((sum, b) => sum + (b.size || 0), 0);
                        const savedBytes = Math.max(0, rawTotal - actualTotal);
                        const ratio = rawTotal > 0 ? Math.round((savedBytes / rawTotal) * 100) : 0;
                        return ratio > 0 ? `-${ratio}% (${(savedBytes / 1024).toFixed(0)} KB)` : "0%";
                      })()}
                    </div>
                  </div>
                  <div className="bg-white/80 backdrop-blur-xs p-3 rounded-xl border border-blue-100/60">
                    <div className="text-[10px] font-semibold text-slate-400">压缩备份占比</div>
                    <div className="text-base font-bold text-purple-700 font-mono mt-0.5">
                      {backups.length > 0 
                        ? `${Math.round((backups.filter(b => b.isCompressed).length / backups.length) * 100)}%` 
                        : "100%"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8" id="backup_control_grid">
                
                {/* 1. List of Backups Panel (Col Span 2) */}
                <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 flex flex-col space-y-4" id="backups_list_card">
                  <div className="flex justify-between items-center pb-2 border-b border-slate-100 flex-wrap gap-2">
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                        <Database className="w-4 h-4 text-blue-600" /> 备份快照控制台
                      </h3>
                      <p className="text-[10px] text-slate-400">支持还原、解压预览、下载 Gzip 压缩包或原生 JSON 快照</p>
                    </div>
                    <button 
                      onClick={fetchBackups}
                      className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 font-bold bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${backupLoading ? "animate-spin" : ""}`} />
                      刷新列表
                    </button>
                  </div>

                  {backupLoading && backups.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-slate-400 space-y-2">
                      <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
                      <span className="text-xs font-semibold">正在扫描存储区备份快照...</span>
                    </div>
                  ) : backups.length === 0 ? (
                    <div className="text-center py-16 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200 space-y-2">
                      <Database className="w-10 h-10 mx-auto text-slate-300" />
                      <p className="text-xs font-semibold text-slate-500">尚无任何备份记录，请在右侧创建首个 Gzip 压缩备份快照</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse" id="backups_table">
                        <thead>
                          <tr className="border-b border-slate-100 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                            <th className="py-3 px-2">备份名称 / 备注</th>
                            <th className="py-3 px-2">存储规格 / 压缩</th>
                            <th className="py-3 px-2 hidden sm:table-cell">频道数据量</th>
                            <th className="py-3 px-2 hidden md:table-cell">备份类型</th>
                            <th className="py-3 px-2 hidden lg:table-cell">生成时间</th>
                            <th className="py-3 px-2 text-right">控制台操作</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs text-slate-600">
                          {backups.map((back) => {
                            const isManual = back.type === "manual";
                            const isAutoSafe = back.filename.includes("_before_restore_");
                            const formattedSize = back.size < 1024 
                              ? `${back.size} B` 
                              : `${(back.size / 1024).toFixed(1)} KB`;
                            const formattedUncompressed = back.uncompressedSize && back.uncompressedSize > 0
                              ? (back.uncompressedSize < 1024 ? `${back.uncompressedSize} B` : `${(back.uncompressedSize / 1024).toFixed(1)} KB`)
                              : "";
                            const dateObj = new Date(back.createdAt);
                            const displayTime = isNaN(dateObj.getTime()) 
                              ? "未知时间" 
                              : dateObj.toLocaleString("zh-CN", {
                                  year: "numeric",
                                  month: "2-digit",
                                  day: "2-digit",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  second: "2-digit",
                                });

                            return (
                              <tr key={back.filename} className="hover:bg-slate-50/50 transition">
                                <td className="py-3 px-2">
                                  <div className="font-semibold text-slate-800 truncate max-w-xs flex items-center gap-1.5" title={back.filename}>
                                    <span>{back.tag}</span>
                                    {back.isCompressed && (
                                      <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                        GZIP
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-400 font-mono truncate max-w-xs">
                                    {back.filename}
                                  </div>
                                </td>
                                <td className="py-3 px-2 font-mono">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-[11px] font-bold text-slate-800">{formattedSize}</span>
                                    {back.isCompressed && back.compressionRatio > 0 && (
                                      <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100">
                                        ↓{back.compressionRatio}%
                                      </span>
                                    )}
                                  </div>
                                  {back.isCompressed && formattedUncompressed && (
                                    <div className="text-[9px] text-slate-400">
                                      原体积: {formattedUncompressed}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-2 font-mono hidden sm:table-cell">
                                  <div className="text-[11px] font-semibold text-slate-700">
                                    {back.channelCount} 频道
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    {back.groupCount} 分组
                                  </div>
                                </td>
                                <td className="py-3 px-2 hidden md:table-cell">
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    isAutoSafe
                                      ? "bg-amber-50 text-amber-700 border border-amber-200"
                                      : isManual
                                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200" 
                                        : "bg-blue-50 text-blue-700 border border-blue-200"
                                  }`}>
                                    {isAutoSafe ? "应急防丢" : isManual ? "手动快照" : "自动化快照"}
                                  </span>
                                </td>
                                <td className="py-3 px-2 text-[10px] font-medium text-slate-500 hidden lg:table-cell font-mono">
                                  {displayTime}
                                </td>
                                <td className="py-3 px-2 text-right space-x-1.5 whitespace-nowrap">
                                  <button
                                    onClick={() => restoreBackup(back.filename, back.isCompressed)}
                                    className="bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold px-2.5 py-1.5 rounded-lg transition text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                    title="将系统数据完全恢复到此备份快照"
                                  >
                                    <RefreshCw className="w-3 h-3" />
                                    还原
                                  </button>
                                  <button
                                    onClick={(e) => downloadApiFile(`/api/backups/download/${encodeURIComponent(back.filename)}`, back.filename, e)}
                                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-2.5 py-1.5 rounded-lg transition text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                    title="下载原始备份文件"
                                  >
                                    <Download className="w-3 h-3" />
                                    下载
                                  </button>
                                  <button
                                    onClick={() => deleteBackup(back.filename)}
                                    className="bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold px-2 py-1.5 rounded-lg transition text-[11px] cursor-pointer"
                                    title="永久删除此备份"
                                  >
                                    删除
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* 2. Control Form Sidebar (Col Span 1) */}
                <div className="space-y-6" id="backup_utilities_panel">
                  
                  {/* Create Manual Backup Block */}
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4 shadow-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                        <Plus className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-800 text-sm">创建手动物理快照</h3>
                        <p className="text-[10px] text-slate-400">生成可随时还原的数据库快照</p>
                      </div>
                    </div>
                    
                    <form onSubmit={createBackup} className="space-y-4 text-xs font-semibold text-slate-600">
                      <div className="space-y-1.5">
                        <label className="text-slate-500">填写快照备注名称 (Tag)</label>
                        <input 
                          type="text"
                          value={manualBackupTag}
                          onChange={(e) => setManualBackupTag(e.target.value)}
                          placeholder="例如: 整理分组之前、极速稳定版备份"
                          className="w-full text-xs p-2.5 border border-slate-200 rounded-xl bg-slate-50 focus:outline-none focus:border-emerald-500 focus:bg-white transition-all"
                          maxLength={30}
                        />
                      </div>

                      {/* Compression toggle */}
                      <div className="p-3 bg-purple-50/50 border border-purple-100 rounded-xl space-y-1.5">
                        <label className="flex items-center justify-between cursor-pointer">
                          <span className="font-bold text-purple-950 flex items-center gap-1.5">
                            <Shield className="w-3.5 h-3.5 text-purple-600" />
                            启用 Gzip 高效压缩
                          </span>
                          <input 
                            type="checkbox"
                            checked={backupCompress}
                            onChange={(e) => setBackupCompress(e.target.checked)}
                            className="w-4 h-4 text-purple-600 rounded cursor-pointer accent-purple-600"
                          />
                        </label>
                        <p className="text-[10px] text-purple-700 font-normal leading-relaxed">
                          {backupCompress ? "格式为 .json.gz，体积减少 80%~90%，还原时自动解压" : "生成未经压缩的原生 .json 文本文件"}
                        </p>
                      </div>

                      <button
                        type="submit"
                        disabled={backupLoading}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold py-2.5 rounded-xl transition text-xs shadow-sm shadow-emerald-500/10 cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        {backupLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                        立即生成备份快照
                      </button>
                    </form>
                  </div>

                  {/* Quick Export Live Database Shortcuts */}
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-3.5 shadow-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <Download className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-800 text-sm">一键导出当前系统</h3>
                        <p className="text-[10px] text-slate-400">直接下载实时数据镜像至本地电脑</p>
                      </div>
                    </div>
                    
                    <div className="space-y-2 pt-1">
                      <button
                        onClick={(e) => downloadApiFile("/api/backups/export?compress=true", `radio_full_backup_${new Date().toISOString().slice(0,10)}.json.gz`, e)}
                        className="w-full bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200/80 font-bold py-2 px-3 rounded-xl transition text-xs flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Download className="w-3.5 h-3.5 text-purple-600" />
                          导出 Gzip 压缩备份包
                        </span>
                        <span className="text-[10px] bg-purple-200/60 px-1.5 py-0.5 rounded font-mono font-bold">.json.gz</span>
                      </button>

                      <button
                        onClick={(e) => downloadApiFile("/api/backups/export?compress=false", `radio_full_backup_${new Date().toISOString().slice(0,10)}.json`, e)}
                        className="w-full bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold py-2 px-3 rounded-xl transition text-xs flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Download className="w-3.5 h-3.5 text-slate-500" />
                          导出原生 JSON 备份
                        </span>
                        <span className="text-[10px] bg-slate-200/60 px-1.5 py-0.5 rounded font-mono font-bold">.json</span>
                      </button>

                      <button
                        onClick={(e) => downloadApiFile("/api/channels/export", `radio_stations_${new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)}.csv`, e)}
                        className="w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 font-bold py-2 px-3 rounded-xl transition text-xs flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Download className="w-3.5 h-3.5 text-emerald-600" />
                          导出电台 CSV（含各平台 ID）
                        </span>
                        <span className="text-[10px] bg-emerald-200/60 px-1.5 py-0.5 rounded font-mono font-bold">.csv</span>
                      </button>
                    </div>
                  </div>

                  {/* Upload Local Custom Backup File Block */}
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4 shadow-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                        <UploadCloud className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-800 text-sm">导入外部备份恢复</h3>
                        <p className="text-[10px] text-slate-400">支持 .json 与 .json.gz 压缩包</p>
                      </div>
                    </div>
                    
                    <div className="text-xs text-slate-500 leading-relaxed font-sans">
                      选择已保存的备份镜像（支持 <b>.json.gz</b> 压缩包或 <b>.json</b> 原生文件），系统将校验结构并一键完成全量电台与分组恢复。
                    </div>

                    <div className="relative border-2 border-dashed border-indigo-200 rounded-2xl p-4 text-center hover:bg-indigo-50/30 transition cursor-pointer group">
                      <input 
                        type="file"
                        accept=".json,.gz,.json.gz"
                        onChange={handleUploadBackupLocal}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        id="backup_file_upload_input"
                      />
                      <div className="space-y-1.5 text-slate-500 group-hover:text-indigo-600 transition">
                        <Database className="w-7 h-7 mx-auto text-indigo-400 group-hover:scale-110 transition-transform" />
                        <div className="text-xs font-bold text-indigo-700">点击此处或拖拽备份文件上传</div>
                        <div className="text-[10px] text-slate-400">支持 .json.gz, .gz, .json 格式</div>
                      </div>
                    </div>
                  </div>

                </div>

              </div>
            </div>
          )}

        </div>
      </main>

      {/* iOS Bottom Navigation Bar (Mobile Only) */}
      <nav 
        className="fixed bottom-0 left-0 right-0 z-30 bg-white/90 backdrop-blur-xl border-t border-slate-200/80 md:hidden px-2 pt-1.5 pb-safe flex items-center justify-around shadow-lg shadow-slate-900/5 select-none"
        id="ios_bottom_nav"
      >
        <button
          onClick={() => setActiveTab("dashboard")}
          className={`flex flex-col items-center py-1 px-3 rounded-2xl transition-all active:scale-90 cursor-pointer ${
            activeTab === "dashboard" ? "text-blue-600 font-bold" : "text-slate-400 hover:text-slate-600"
          }`}
        >
          <Activity className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] tracking-tight">概览</span>
        </button>

        <button
          onClick={() => setActiveTab("channels")}
          className={`flex flex-col items-center py-1 px-3 rounded-2xl transition-all active:scale-90 cursor-pointer ${
            activeTab === "channels" ? "text-blue-600 font-bold" : "text-slate-400 hover:text-slate-600"
          }`}
        >
          <Radio className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] tracking-tight">频道源</span>
        </button>

        <button
          onClick={() => setActiveTab("sync")}
          className={`flex flex-col items-center py-1 px-3 rounded-2xl transition-all active:scale-90 cursor-pointer ${
            activeTab === "sync" ? "text-blue-600 font-bold" : "text-slate-400 hover:text-slate-600"
          }`}
        >
          <RefreshCw className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] tracking-tight">网络订阅</span>
        </button>

        <button
          onClick={() => setActiveTab("export")}
          className={`flex flex-col items-center py-1 px-3 rounded-2xl transition-all active:scale-90 cursor-pointer ${
            activeTab === "export" ? "text-blue-600 font-bold" : "text-slate-400 hover:text-slate-600"
          }`}
        >
          <Download className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] tracking-tight">导出</span>
        </button>

        <button
          onClick={() => setIsMobileMenuOpen(true)}
          className="flex flex-col items-center py-1 px-3 rounded-2xl transition-all active:scale-90 text-slate-400 hover:text-slate-600 cursor-pointer"
        >
          <Menu className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] tracking-tight">菜单</span>
        </button>
      </nav>

      {/* ──────────────────────────────────────────────────────── */}
      {/* ALL INTERACTION MODAL POPUPS (CHANNELS/SOURCES/SYNCS)   */}
      {/* ──────────────────────────────────────────────────────── */}
      
      {/* 1. Modal Dialog: Create/Update Channel */}
      {isChannelModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans" id="channel_modal">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-100 flex flex-col animate-fade-in font-sans max-h-[90vh]">
            <div className="flex justify-between items-center px-6 py-5 border-b border-slate-100 flex-shrink-0">
              <h3 className="text-sm font-bold text-slate-800">{editingChannel ? "修改电台元数据" : "建立新收录电台"}</h3>
              <button type="button" className="text-slate-400 hover:text-slate-600 font-bold font-sans" onClick={()=>setIsChannelModalOpen(false)}>✕</button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1">
              <form id="channelForm" onSubmit={handleSaveChannel} className="space-y-4 text-xs font-semibold text-slate-600">
              
              {/* AI Assisted Enhancement Toolbar */}
              <div className="bg-gradient-to-r from-indigo-50/80 to-purple-50/80 p-3.5 rounded-xl border border-indigo-100/80 space-y-2.5 font-sans mb-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    <h4 className="text-[12px] font-bold text-indigo-900">✨ AI 智能辅助编辑</h4>
                  </div>
                  <span className="text-[10px] text-indigo-600/70 font-normal">基于大模型 + 蜻蜓FM知识库</span>
                </div>
                <p className="text-[10px] text-slate-500 leading-relaxed font-normal">
                  根据电台名称自动补全高清台标、所属分类、电台简介、发射频率与别名呼号。
                </p>
                <div className="flex flex-wrap gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={runAiEnrich}
                    disabled={isAiEnriching || !channelForm.name.trim()}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold px-3 py-1.5 rounded-lg transition disabled:bg-indigo-300 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer shadow-xs"
                  >
                    <Wand2 className="w-3 h-3" />
                    {isAiEnriching ? "补全中..." : "AI 全能补全"}
                  </button>
                  <button
                    type="button"
                    onClick={runSearchLogo}
                    disabled={isAiLogoSearching || !channelForm.name.trim()}
                    className="bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-bold px-3 py-1.5 rounded-lg transition disabled:bg-purple-300 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer shadow-xs"
                  >
                    <ImageIcon className="w-3 h-3" />
                    {isAiLogoSearching ? "检索Logo..." : "智能获取Logo"}
                  </button>
                  <button
                    type="button"
                    onClick={runAiCategory}
                    disabled={isAiCategorySearching || !channelForm.name.trim()}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold px-3 py-1.5 rounded-lg transition disabled:bg-emerald-300 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer shadow-xs"
                  >
                    <TagIcon className="w-3 h-3" />
                    {isAiCategorySearching ? "分类中..." : "获取电台分类"}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 font-sans">
                <label>频道标准中文名称 (Standard Name) *</label>
                <input 
                  type="text"
                  required
                  value={channelForm.name}
                  onChange={(e)=>setChannelForm({...channelForm, name: e.target.value})}
                  placeholder="如: CCTV-1 综合"
                  className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none placeholder-slate-400 text-slate-800 font-sans"
                />
              </div>

              <div className="space-y-1.5 font-sans">
                <label>电台描述 (Description)</label>
                <textarea
                  value={channelForm.description || ""}
                  onChange={(e)=>setChannelForm({...channelForm, description: e.target.value})}
                  placeholder="如: 中国国际广播电台"
                  rows={2}
                  className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none placeholder-slate-400 text-slate-800 font-sans resize-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5 font-sans">
                  <label>所属省份 (Province)</label>
                  <input type="text"
                    value={channelForm.province || ""}
                    onChange={(e)=>setChannelForm({...channelForm, province: e.target.value})}
                    placeholder="如: 北京"
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none placeholder-slate-400 text-slate-800 font-sans"
                  />
                </div>

                <div className="space-y-1.5 font-sans">
                  <label>所属城市 (City)</label>
                  <input type="text"
                    value={channelForm.city || ""}
                    onChange={(e)=>setChannelForm({...channelForm, city: e.target.value})}
                    placeholder="如: 北京"
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none placeholder-slate-400 text-slate-800 font-sans"
                  />
                </div>
                
                <div className="space-y-1.5 font-sans">
                  <label>电台频率 (Frequency)</label>
                  <input type="text"
                    value={channelForm.frequency || ""}
                    onChange={(e)=>setChannelForm({...channelForm, frequency: e.target.value})}
                    placeholder="如: FM104"
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none placeholder-slate-400 text-slate-800 font-sans"
                  />
                </div>

                <div className="space-y-1.5 font-sans">
                  <label>电台音量增益 (Gain)</label>
                  <input type="number" step="0.1"
                    value={channelForm.gain ?? 1}
                    onChange={(e)=>setChannelForm({...channelForm, gain: parseFloat(e.target.value) || 1})}
                    placeholder="如: 1"
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none placeholder-slate-400 text-slate-800 font-sans"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-slate-600 font-bold">关联直播标签 (选择一个或多个分组) *</label>
                  <button
                    type="button"
                    onClick={runAiCategory}
                    disabled={isAiCategorySearching || !channelForm.name.trim()}
                    className="text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2 py-0.5 rounded-lg border border-emerald-200 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                  >
                    <TagIcon className="w-3 h-3" />
                    {isAiCategorySearching ? "分析中..." : "AI 推荐分类"}
                  </button>
                </div>

                {aiCategorySuggestions.length > 0 && (
                  <div className="bg-emerald-50/60 p-2 rounded-xl border border-emerald-100 flex flex-wrap items-center gap-1.5 font-sans">
                    <span className="text-[10px] font-bold text-emerald-800 flex items-center gap-1">
                      <TagIcon className="w-3 h-3" />
                      推荐分类 (点击快速关联):
                    </span>
                    {aiCategorySuggestions.map((cat) => {
                      const matchedTag = tags.find(t => t.name === cat);
                      const isAlreadyIn = matchedTag ? channelForm.groupIds.includes(matchedTag.id) : channelForm.newGroupsString.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            if (matchedTag) {
                              if (!channelForm.groupIds.includes(matchedTag.id)) {
                                setChannelForm({ ...channelForm, groupIds: [...channelForm.groupIds, matchedTag.id] });
                                showFeedback("success", `已添加分组标签: ${cat}`);
                              } else {
                                setChannelForm({ ...channelForm, groupIds: channelForm.groupIds.filter(id => id !== matchedTag.id) });
                              }
                            } else {
                              const currentNew = channelForm.newGroupsString.split(/[,，、/|\\ \t]+/).map(s => s.trim()).filter(Boolean);
                              if (!currentNew.includes(cat)) {
                                currentNew.push(cat);
                                setChannelForm({ ...channelForm, newGroupsString: currentNew.join(", ") });
                                showFeedback("success", `已添加待创建标签: ${cat}`);
                              }
                            }
                          }}
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md transition flex items-center gap-1 cursor-pointer ${
                            isAlreadyIn 
                              ? "bg-emerald-600 text-white" 
                              : "bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                          }`}
                        >
                          {isAlreadyIn ? <Check className="w-2.5 h-2.5" /> : <Plus className="w-2.5 h-2.5" />}
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span className="flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-indigo-600" />
                      关联分组标签 (多对多)
                      <span className="text-[10px] text-slate-400 font-normal">已选 {channelForm.groupIds.length} 个</span>
                    </span>
                    {channelForm.groupIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setChannelForm({ ...channelForm, groupIds: [] })}
                        className="text-[10px] text-rose-500 hover:text-rose-700 font-bold"
                      >
                        清空已选
                      </button>
                    )}
                  </div>

                  {/* Selected Tags Badges */}
                  {channelForm.groupIds.length > 0 && (
                    <div className="flex flex-wrap gap-1 p-2 bg-indigo-50/40 rounded-xl border border-indigo-100">
                      {channelForm.groupIds.map(gId => {
                        const tagObj = tags.find(t => t.id === gId);
                        if (!tagObj) return null;
                        return (
                          <span key={gId} className="inline-flex items-center gap-1 text-[10px] font-bold bg-indigo-100/80 text-indigo-800 px-2 py-0.5 rounded-lg border border-indigo-200">
                            {tagObj.name}
                            <button
                              type="button"
                              onClick={() => setChannelForm({ ...channelForm, groupIds: channelForm.groupIds.filter(id => id !== gId) })}
                              className="text-indigo-400 hover:text-indigo-700 font-bold"
                            >
                              ✕
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Search and Quick Create Box */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="搜索现有标签 (如: 浙江, 交通)..."
                        value={channelModalTagSearch}
                        onChange={(e) => setChannelModalTagSearch(e.target.value)}
                        className="w-full text-xs pl-8 pr-6 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500 font-medium"
                      />
                      {channelModalTagSearch && (
                        <button
                          type="button"
                          onClick={() => setChannelModalTagSearch("")}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="输入新标签名直接创建..."
                        value={channelModalNewTagName}
                        onChange={(e) => setChannelModalNewTagName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleQuickCreateTagForChannelModal();
                          }
                        }}
                        className="flex-1 text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500 font-medium"
                      />
                      <button
                        type="button"
                        onClick={handleQuickCreateTagForChannelModal}
                        disabled={!channelModalNewTagName.trim() || isCreatingChannelModalTag}
                        className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-bold rounded-lg transition cursor-pointer flex items-center gap-1 shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        新建并勾选
                      </button>
                    </div>
                  </div>

                  {/* Checkbox Grid */}
                  <div className="border border-slate-200 rounded-xl bg-slate-50/60 p-2.5 max-h-36 overflow-y-auto space-y-1 grid grid-cols-2 sm:grid-cols-3 gap-1.5" id="group_checkboxes_pnl">
                    {tags
                      .filter(g => !channelModalTagSearch || g.name.toLowerCase().includes(channelModalTagSearch.toLowerCase().trim()))
                      .map((g) => {
                        const isChecked = channelForm.groupIds.includes(g.id);
                        return (
                          <label key={g.id} className={`flex items-center gap-1.5 cursor-pointer py-1.5 rounded-lg px-2 select-none transition ${isChecked ? 'bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold' : 'hover:bg-slate-100 border border-transparent text-slate-700'}`}>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                let newIds = [...channelForm.groupIds];
                                if (checked) {
                                  if (!newIds.includes(g.id)) newIds.push(g.id);
                                } else {
                                  newIds = newIds.filter(id => id !== g.id);
                                }
                                setChannelForm({ ...channelForm, groupIds: newIds });
                              }}
                              className="rounded text-indigo-600 focus:ring-indigo-500 w-3.5 h-3.5 border-slate-300"
                            />
                            <span className="text-[11px] truncate">{g.name}</span>
                          </label>
                        );
                      })}
                    {tags.filter(g => !channelModalTagSearch || g.name.toLowerCase().includes(channelModalTagSearch.toLowerCase().trim())).length === 0 && (
                      <div className="col-span-full py-3 text-center text-xs text-slate-400">
                        未检索到匹配标签，可在上方直接新建并自动勾选
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start font-sans">
                <div className="space-y-1.5 font-sans md:col-span-2">
                  <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                    <span>EPG 节目匹配 ID (epgId) *</span>
                    <button
                      type="button"
                      onClick={() => runAiRecommend(channelForm.id || "", channelForm.name)}
                      disabled={aiRecommendLoading}
                      className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] px-2 py-0.5 rounded-lg transition font-bold border border-indigo-200/60 flex items-center gap-1 cursor-pointer disabled:bg-slate-100 disabled:text-slate-400"
                    >
                      {aiRecommendLoading ? "AI匹配中..." : "🤖 AI 匹配"}
                    </button>
                  </div>
                  <input 
                    type="text"
                    required
                    value={channelForm.epgId}
                    onChange={(e)=>setChannelForm({...channelForm, epgId: e.target.value})}
                    placeholder="如: cctv1"
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none font-mono placeholder-slate-400 text-slate-800"
                  />

                  {aiRecommendError && (
                    <p className="text-[10px] text-rose-600 font-bold mt-1 leading-relaxed bg-rose-50 p-2 rounded-lg border border-rose-100 font-sans">{aiRecommendError}</p>
                  )}

                  {aiRecommends.length > 0 && (
                    <div className="mt-2 bg-indigo-50/30 p-2.5 rounded-xl border border-indigo-100 space-y-2 max-h-48 overflow-y-auto font-sans">
                      <p className="text-[10px] font-bold text-indigo-800">Gemini AI 智能推荐匹配 (点击采纳)：</p>
                      <div className="flex flex-col gap-1.5 font-sans">
                        {aiRecommends.map((rec) => (
                          <div 
                            key={rec.epgId}
                            onClick={() => {
                              setChannelForm({ ...channelForm, epgId: rec.epgId });
                              showFeedback("success", `已填充 "${rec.epgId}"`);
                            }}
                            className="bg-white hover:bg-indigo-50 p-2 rounded-lg border border-indigo-100/50 flex justify-between items-center transition cursor-pointer hover:border-indigo-300"
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">{rec.epgId}</span>
                                <span className="font-bold text-slate-700 text-[10px]">({rec.displayName})</span>
                              </div>
                              <p className="text-[9px] text-slate-400 leading-normal">{rec.reason}</p>
                            </div>
                            <span className="text-[9px] bg-emerald-50 text-emerald-700 px-1.5 py-0.5 font-bold rounded-sm">
                              {(rec.confidence * 100).toFixed(0)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* 四个平台 ID 独立成两行（蜻蜓 / 云听 · 喜马 / 央广） */}
                <div className="md:col-span-2 flex items-center gap-2 pt-1">
                  <span className="text-[11px] font-bold text-slate-600 shrink-0">平台 ID</span>
                  <span className="flex-1 h-px bg-slate-200/80" />
                  <span className="text-[10px] text-slate-400 shrink-0">蜻蜓FM · 云听 · 喜马拉雅 · 央广网</span>
                </div>

                <div className="space-y-1.5 font-sans">
                  <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                    <span>蜻蜓FM 电台 ID (qingtingId)</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleMatchQtfmId}
                        disabled={isQtfmMatching}
                        className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] px-2 py-0.5 rounded-lg transition font-bold border border-emerald-200/60 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        title="根据输入的电台名称在蜻蜓FM广播库中查找对应电台ID"
                      >
                        {isQtfmMatching ? "匹配中..." : "🔍 自动匹配ID"}
                      </button>
                      <span className="text-[9px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">EPG 直连</span>
                    </div>
                  </div>
                  <input 
                    type="text"
                    value={channelForm.qingtingId || ""}
                    onChange={(e)=>setChannelForm({...channelForm, qingtingId: e.target.value})}
                    placeholder="如: 5022287 或 266"
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none font-mono placeholder-slate-400 text-slate-800"
                  />
                  <p className="text-[10px] font-normal leading-relaxed flex items-center gap-1.5 min-h-[14px]">
                    {channelForm.qingtingId ? (
                      <>
                        <span className="text-emerald-600 font-mono truncate">✓ 已绑定 {channelForm.qingtingId}</span>
                        <a
                          href={`https://webapi.qingting.fm/api/mobile/radio/channels/${channelForm.qingtingId}/`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-600 hover:text-indigo-800 hover:underline shrink-0"
                        >
                          测试接口 ↗
                        </a>
                      </>
                    ) : (
                      <span className="text-slate-400">用于自动拉取蜻蜓FM官方最新节目单，无需第三方 XMLTV 源。</span>
                    )}
                  </p>
                </div>

                <div className="space-y-1.5 font-sans">
                  <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                    <span>Radio CN 电台 ID (radioCnId)</span>
                    <span className="text-[9px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">云听</span>
                  </div>
                  <input 
                    type="text"
                    value={channelForm.radioCnId || ""}
                    onChange={(e)=>setChannelForm({...channelForm, radioCnId: e.target.value})}
                    placeholder="如: rcn_1001"
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none font-mono placeholder-slate-400 text-slate-800"
                  />
                  <p className="text-[10px] font-normal leading-relaxed min-h-[14px]">
                    {channelForm.radioCnId ? (
                      <span className="text-emerald-600 font-mono truncate">✓ 已绑定 {channelForm.radioCnId}</span>
                    ) : (
                      <span className="text-slate-400">用于关联云听广播频段库及官方直播源。</span>
                    )}
                  </p>
                </div>

                {/* 多平台电台 ID：喜马拉雅 / 央广网（与上方字段同列对齐） */}
                <div className="space-y-1.5 font-sans">
                  <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                    <span>喜马拉雅 电台 ID</span>
                    <span className="text-[9px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">喜马</span>
                  </div>
                  <input
                    type="text"
                    value={channelForm.ximalayaId || ""}
                    onChange={(e)=>setChannelForm({...channelForm, ximalayaId: e.target.value})}
                    placeholder="如: 2629"
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none font-mono placeholder-slate-400 text-slate-800"
                  />
                  <p className="text-[10px] font-normal leading-relaxed min-h-[14px]">
                    {channelForm.ximalayaId ? (
                      <span className="text-emerald-600 font-mono truncate">✓ 已填写 {channelForm.ximalayaId}</span>
                    ) : (
                      <span className="text-slate-400">喜马拉雅电台/专辑 ID。</span>
                    )}
                  </p>
                </div>

                <div className="space-y-1.5 font-sans">
                  <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                    <span>央广网 电台 ID</span>
                    <span className="text-[9px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">央广</span>
                  </div>
                  <input
                    type="text"
                    value={channelForm.cnrId || ""}
                    onChange={(e)=>setChannelForm({...channelForm, cnrId: e.target.value})}
                    placeholder="如: 1001"
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none font-mono placeholder-slate-400 text-slate-800"
                  />
                  <p className="text-[10px] font-normal leading-relaxed min-h-[14px]">
                    {channelForm.cnrId ? (
                      <span className="text-emerald-600 font-mono truncate">✓ 已填写 {channelForm.cnrId}</span>
                    ) : (
                      <span className="text-slate-400">央广网广播频率 ID。</span>
                    )}
                  </p>
                </div>

                {editingChannel && (
                  <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] font-normal bg-slate-50/80 px-3 py-2 rounded-xl border border-slate-200/70">
                    <span className="text-slate-500 flex items-center gap-1">
                      平台数量 <strong className="text-slate-800 font-mono text-[11px]">{[channelForm.qingtingId, channelForm.radioCnId, channelForm.ximalayaId, channelForm.cnrId].filter(v => v && String(v).trim()).length}</strong>
                    </span>
                    <span className="text-slate-500 flex items-center gap-1">
                      直播流数量 <strong className="text-slate-800 font-mono text-[11px]">{editingChannel.streamCount ?? editingChannel.sources?.length ?? 0}</strong>
                    </span>
                  </div>
                )}
              </div>

              {/* Logo Section with Preset Library, Live Preview, and Candidate Gallery */}
              <div className="space-y-2 font-sans">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="text-slate-700 font-bold text-xs flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
                    频道台标图片图标 (Logo URL)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPresetLogoSearch(channelForm.name || "");
                        setIsPresetLogoModalOpen(true);
                      }}
                      className="text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-lg border border-indigo-200 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer shadow-2xs"
                      title="打开预置台标信息库，涵盖央视、各省卫视、港澳台、国际名台及全国广播电台全套高清台标"
                    >
                      <BookOpen className="w-3 h-3 text-indigo-600" />
                      预置台标库
                    </button>
                    <button
                      type="button"
                      onClick={runSearchLogo}
                      disabled={isAiLogoSearching || !channelForm.name.trim()}
                      className="text-purple-700 bg-purple-50 hover:bg-purple-100 px-2.5 py-1 rounded-lg border border-purple-200 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-50 shadow-2xs"
                    >
                      <Sparkles className="w-3 h-3" />
                      {isAiLogoSearching ? "搜索中..." : "在线搜索Logo"}
                    </button>
                  </div>
                </div>

                {/* Instant Preset Match Auto-Recommendation Banner */}
                {quickPresetMatch && channelForm.logo !== quickPresetMatch.logo && (
                  <div className="bg-indigo-50/90 border border-indigo-200/90 rounded-xl p-2.5 flex items-center justify-between gap-3 text-xs shadow-2xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-white border border-indigo-100 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                        <img 
                          src={quickPresetMatch.logo} 
                          alt={quickPresetMatch.name} 
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = DEFAULT_FALLBACK_LOGO_SVG;
                          }}
                        />
                      </div>
                      <div className="truncate">
                        <span className="font-bold text-indigo-900 block truncate text-[11px]">
                          预置库已找到匹配台标：{quickPresetMatch.name}
                        </span>
                        <span className="text-[10px] text-indigo-600 block">
                          {quickPresetMatch.categoryLabel} · 官方透明高清台标
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setChannelForm(prev => ({ ...prev, logo: quickPresetMatch.logo }));
                        showFeedback("success", `已采纳预置库台标: ${quickPresetMatch.name}`);
                      }}
                      className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold shrink-0 transition shadow-2xs cursor-pointer flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" /> 一键填入
                    </button>
                  </div>
                )}
                
                <div className="flex items-center gap-3">
                  <div 
                    onClick={() => {
                      if (channelForm.logo) {
                        openEnlargedLogo({
                          url: channelForm.logo,
                          title: channelForm.name ? `${channelForm.name} - 台标预览` : "台标预览",
                        });
                      }
                    }}
                    className={`w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex-shrink-0 flex items-center justify-center overflow-hidden p-1 shadow-2xs relative group/editlogo ${
                      channelForm.logo ? "cursor-zoom-in hover:border-indigo-400" : ""
                    }`}
                    title={channelForm.logo ? "点击放大预览台标" : "台标预览"}
                  >
                    {channelForm.logo ? (
                      <>
                        <img 
                          src={channelForm.logo} 
                          alt="台标预览" 
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = DEFAULT_FALLBACK_LOGO_SVG;
                          }}
                        />
                        <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover/editlogo:opacity-100 transition-opacity rounded-xl flex items-center justify-center pointer-events-none">
                          <ZoomIn className="w-3.5 h-3.5 text-white drop-shadow-xs" />
                        </div>
                      </>
                    ) : (
                      <Radio className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                  <input 
                    type="url"
                    value={channelForm.logo}
                    onChange={(e)=>setChannelForm({...channelForm, logo: e.target.value})}
                    placeholder="https://..."
                    className="flex-1 text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none font-mono placeholder-slate-400 text-slate-800"
                  />
                </div>

                {aiLogoCandidates.length > 0 && (
                  <div className="bg-purple-50/50 p-2.5 rounded-xl border border-purple-100 space-y-2 font-sans">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-purple-900 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-purple-600" />
                        台标候选图库 (共 {aiLogoCandidates.length} 个，点击直接采纳):
                      </span>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-40 overflow-y-auto p-1">
                      {aiLogoCandidates.map((cand, idx) => {
                        const isSelected = channelForm.logo === cand.url;
                        return (
                          <div
                            key={cand.url + idx}
                            onClick={() => {
                              setChannelForm(prev => ({ ...prev, logo: cand.url }));
                              showFeedback("success", `已应用 ${cand.title || '该台标'}`);
                            }}
                            className={`p-1.5 rounded-xl border flex flex-col items-center gap-1 cursor-pointer transition relative group ${
                              isSelected 
                                ? "bg-purple-100/80 border-purple-500 shadow-xs" 
                                : "bg-white border-slate-200 hover:border-purple-300 hover:bg-purple-50/50"
                            }`}
                          >
                            <div className="w-10 h-10 rounded-lg bg-white border border-slate-100 flex items-center justify-center p-0.5 overflow-hidden relative group/candimg">
                              <img 
                                src={cand.url} 
                                alt={cand.title} 
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-contain"
                                onError={(e) => {
                                  e.currentTarget.onerror = null;
                                  e.currentTarget.src = DEFAULT_FALLBACK_LOGO_SVG;
                                }}
                              />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEnlargedLogo({
                                    url: cand.url,
                                    title: `${channelForm.name || "电台"} - ${cand.title || cand.source || "候选台标"}`,
                                  });
                                }}
                                className="absolute inset-0 bg-slate-900/50 opacity-0 group-hover/candimg:opacity-100 transition-opacity flex items-center justify-center text-white"
                                title="放大查看"
                              >
                                <ZoomIn className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <span className="text-[8px] font-bold text-slate-600 text-center truncate max-w-full px-1">
                              {cand.source || `候选 ${idx + 1}`}
                            </span>
                            {isSelected && (
                              <div className="absolute top-1 right-1 bg-purple-600 text-white rounded-full p-0.5">
                                <Check className="w-2.5 h-2.5" />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5 font-sans">
                <label>匹配兼容等别名 (Comma Separated)</label>
                <input 
                  type="text"
                  value={channelForm.alias}
                  onChange={(e)=>setChannelForm({...channelForm, alias: e.target.value})}
                  placeholder="如: cctv1, 中央一套, CCTV-1 HD"
                  className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none placeholder-slate-400 text-slate-800"
                />
                <p className="text-[10px] text-slate-400 font-medium font-sans">导入不同直播源时，只要名字撞到了这些别名，就会自动归为此频道的源。</p>
              </div>

              {/* Channel Disabled / Discontinued Status Toggle */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5 font-sans">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5 pr-2">
                    <label htmlFor="channel_disabled_toggle" className="text-xs font-bold text-slate-800 flex items-center gap-1.5 cursor-pointer">
                      <PowerOff className={`w-3.5 h-3.5 ${channelForm.disabled ? "text-amber-600" : "text-slate-400"}`} />
                      频道停播标记（已停播，仅用于记录）
                    </label>
                    <p className="text-[10px] text-slate-500 font-normal leading-relaxed">
                      勾选后此频道标记为已停播，系统仅保留其历史信息与线路供记录备忘，不再向 M3U / TXT / EPG 导出。
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      id="channel_disabled_toggle"
                      checked={channelForm.disabled}
                      onChange={(e) => setChannelForm({ ...channelForm, disabled: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
                  </label>
                </div>
              </div>

              </form>
            </div>
            <div className="flex gap-3 px-6 py-5 border-t border-slate-100 bg-slate-50/50 rounded-b-2xl flex-shrink-0">
              <button 
                type="button" 
                onClick={()=>setIsChannelModalOpen(false)}
                className="w-1/3 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl cursor-pointer text-center font-bold font-sans bg-white"
              >
                取消
              </button>
              <button 
                type="submit" 
                form="channelForm"
                className="w-2/3 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-slate-50 rounded-xl cursor-pointer text-center font-bold font-sans shadow-md"
              >
                保存设置
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Modal Dialog: Create/Update Scheduled Sync Subscription */}
      {isSyncModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans" id="sync_modal">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-5 flex flex-col animate-fade-in font-sans">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-800 font-sans">{editingSync ? "修改定时拉取任务" : "建立新增从网络 URL 拉取同步"}</h3>
              <button className="text-slate-400 hover:text-slate-600 font-bold" onClick={()=>setIsSyncModalOpen(false)}>✕</button>
            </div>
            
            <form onSubmit={handleSaveSync} className="space-y-4 text-xs font-semibold text-slate-600">
              <div className="space-y-1.5 font-sans">
                <label>同步任务备注名称 *</label>
                <input 
                  type="text"
                  required
                  value={syncForm.name}
                  onChange={(e)=>setSyncForm({...syncForm, name: e.target.value})}
                  placeholder="如: Github 超速 M3U IPv6 源"
                  className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 dark:border-slate-700 focus:outline-none placeholder-slate-400 text-slate-800"
                />
              </div>

              <div className="space-y-1.5 font-sans">
                <label>远程 M3U / TXT 源文件地址 URL *</label>
                <input 
                  type="url"
                  required
                  value={syncForm.url}
                  onChange={(e)=>setSyncForm({...syncForm, url: e.target.value})}
                  placeholder="https://raw.githubusercontent.com/..."
                  className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none font-mono placeholder-slate-400 text-slate-800"
                />
                <p className="text-[10px] text-slate-400 font-medium font-sans">支持从 Github 转换 raw url 后直接请求导入新源。</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label>文件类型 (Format Type)</label>
                  <select 
                    value={syncForm.type}
                    onChange={(e)=>setSyncForm({...syncForm, type: e.target.value as "m3u" | "txt"})}
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl bg-slate-50 focus:outline-none font-bold text-slate-700 font-sans"
                  >
                    <option value="m3u">M3U Playlist 格式</option>
                    <option value="txt">纯文本 TXT 格式</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label>自动定时同步后台自动拉取</label>
                  <div className="flex items-center gap-2.5 h-10">
                    <input 
                      type="checkbox" 
                      checked={syncForm.autoSync}
                      onChange={(e)=>setSyncForm({...syncForm, autoSync: e.target.checked})}
                      className="w-4 h-4 text-indigo-600 rounded"
                    />
                    <span className="font-sans">定时轮询拉取</span>
                  </div>
                </div>
              </div>

              {syncForm.autoSync && (
                <div className="space-y-1.5 animate-fade-in font-sans">
                  <label>自动轮询周期频度 (小时/h)</label>
                  <select 
                    value={syncForm.syncInterval}
                    onChange={(e)=>setSyncForm({...syncForm, syncInterval: Number(e.target.value)})}
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl bg-slate-50 focus:outline-none font-semibold text-slate-700"
                  >
                    <option value={1}>每隔 1 小时 (轮询检测)</option>
                    <option value={6}>每隔 6 小时</option>
                    <option value={12}>每隔 12 小时</option>
                    <option value={24}>每隔 24 小时 (每日晚间同步)</option>
                  </select>
                </div>
              )}

              

              <div className="flex gap-3 pt-3">
                <button 
                  type="button" 
                  onClick={()=>setIsSyncModalOpen(false)}
                  className="w-1/3 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl cursor-pointer text-center font-bold font-sans"
                >
                  取消
                </button>
                <button 
                  type="submit" 
                  className="w-2/3 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-slate-50 rounded-xl cursor-pointer text-center font-bold font-sans shadow-md"
                >
                  {editingSync ? "保存修改" : "建立同步订阅"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Modal Dialog: Create/Update Live Play Source */}
      {isSourceModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4" id="source_modal">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-5 flex flex-col animate-fade-in">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-800">
                {editingSource ? "维护修改直播线路链接" : `为 [ ${selectedChannel?.name} ] 添加新播放线路`}
              </h3>
              <button className="text-slate-400 hover:text-slate-600 font-bold" onClick={()=>setIsSourceModalOpen(false)}>✕</button>
            </div>
            
             <form onSubmit={handleSaveSource} className="space-y-4 text-xs font-semibold text-slate-600">
              <div className="space-y-1.5 font-semibold text-slate-600">
                <label>播放流源链接 (HLS / m3u8 / RTSP / FLV / rtmp) *</label>
                <input 
                  type="text"
                  required
                  value={sourceForm.url}
                  onChange={(e)=>setSourceForm({...sourceForm, url: e.target.value})}
                  placeholder="如 http://... 或 rtsp://..."
                  className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                

                              </div>

              <div className="flex gap-3 pt-3">
                <button 
                  type="button" 
                  onClick={()=>setIsSourceModalOpen(false)}
                  className="w-1/3 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl cursor-pointer text-center font-bold font-sans"
                >
                  取消
                </button>
                <button 
                  type="submit" 
                  className="w-2/3 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-slate-50 rounded-xl cursor-pointer text-center font-bold font-sans shadow-md"
                >
                  保存直播源
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Modal Dialog: Batch Update Group */}
      {isBatchGroupModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans" id="batch_group_modal">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-5 flex flex-col animate-fade-in font-sans">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-800 font-sans">批量修改/调整频道标签 (共选中 {selectedChannelIds.length} 条频道)</h3>
              <button className="text-slate-400 hover:text-slate-600 font-bold" onClick={()=>setIsBatchGroupModalOpen(false)}>✕</button>
            </div>
            
            <form onSubmit={handleBatchGroupSubmit} className="space-y-4 text-xs font-semibold text-slate-600">
              <div className="space-y-1.5 font-sans">
                <label className="text-slate-700 block col-span-2">操作模式 *</label>
                <div className="grid grid-cols-3 gap-2 p-2 bg-slate-50 border border-slate-200 rounded-xl">
                  <label className="flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="radio"
                      name="batchGroupMode"
                      checked={batchGroupForm.mode === "append"}
                      onChange={() => setBatchGroupForm({ ...batchGroupForm, mode: "append" })}
                      className="w-3.5 h-3.5 text-indigo-600 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                    />
                    <span className="text-[11px] font-bold text-slate-700">追加标签</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="radio"
                      name="batchGroupMode"
                      checked={batchGroupForm.mode === "replace"}
                      onChange={() => setBatchGroupForm({ ...batchGroupForm, mode: "replace" })}
                      className="w-3.5 h-3.5 text-indigo-600 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                    />
                    <span className="text-[11px] font-bold text-slate-700">覆盖替换</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="radio"
                      name="batchGroupMode"
                      checked={batchGroupForm.mode === "remove"}
                      onChange={() => setBatchGroupForm({ ...batchGroupForm, mode: "remove" })}
                      className="w-3.5 h-3.5 text-indigo-600 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                    />
                    <span className="text-[11px] font-bold text-slate-700 text-rose-600">批量移出</span>
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-slate-700 block font-bold">选择目标标签 (可单选或多选) *</label>
                  <span className="text-[10px] text-slate-400 font-normal">已选 {batchGroupForm.tagIds?.length || 0} 个</span>
                </div>

                {/* Selected Tags Badges */}
                {(batchGroupForm.tagIds || []).length > 0 && (
                  <div className="flex flex-wrap gap-1 p-2 bg-blue-50/50 rounded-xl border border-blue-100 max-h-20 overflow-y-auto">
                    {batchGroupForm.tagIds.map(gId => {
                      const tagObj = tags.find(t => t.id === gId);
                      if (!tagObj) return null;
                      return (
                        <span key={gId} className="inline-flex items-center gap-1 text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-lg border border-blue-200">
                          {tagObj.name}
                          <button
                            type="button"
                            onClick={() => setBatchGroupForm({ ...batchGroupForm, tagIds: batchGroupForm.tagIds.filter(id => id !== gId) })}
                            className="text-blue-400 hover:text-blue-700 font-bold"
                          >
                            ✕
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Search and Quick Create Box */}
                <div className="space-y-1.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="搜索现有标签 (如: 浙江, 交通)..."
                      value={batchModalTagSearch}
                      onChange={(e) => setBatchModalTagSearch(e.target.value)}
                      className="w-full text-xs pl-8 pr-6 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500 font-medium"
                    />
                    {batchModalTagSearch && (
                      <button
                        type="button"
                        onClick={() => setBatchModalTagSearch("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="输入新标签名直接创建..."
                      value={batchModalNewTagName}
                      onChange={(e) => setBatchModalNewTagName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleQuickCreateTagForBatchModal();
                        }
                      }}
                      className="flex-1 text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500 font-medium"
                    />
                    <button
                      type="button"
                      onClick={handleQuickCreateTagForBatchModal}
                      disabled={!batchModalNewTagName.trim() || isCreatingBatchModalTag}
                      className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-bold rounded-lg transition cursor-pointer flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                      新建并勾选
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2.5 bg-slate-50/50 border border-slate-200 rounded-xl">
                  {tags
                    .filter(g => !batchModalTagSearch || g.name.toLowerCase().includes(batchModalTagSearch.toLowerCase().trim()))
                    .map((group) => {
                      const isGroupChecked = batchGroupForm.tagIds.includes(group.id);
                      return (
                        <label 
                          key={group.id} 
                          className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer select-none transition ${
                            isGroupChecked 
                              ? "bg-blue-50/60 border-blue-200 text-blue-700 font-bold" 
                              : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="w-3.5 h-3.5 text-blue-600 border-slate-300 rounded focus:ring-blue-500 cursor-pointer"
                            checked={isGroupChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setBatchGroupForm({
                                  ...batchGroupForm,
                                  tagIds: [...(batchGroupForm.tagIds || []), group.id]
                                });
                              } else {
                                setBatchGroupForm({
                                  ...batchGroupForm,
                                  tagIds: (batchGroupForm.tagIds || []).filter(id => id !== group.id)
                                });
                              }
                            }}
                          />
                          <span className="truncate">{group.name}</span>
                        </label>
                      );
                    })}
                  {tags.filter(g => !batchModalTagSearch || g.name.toLowerCase().includes(batchModalTagSearch.toLowerCase().trim())).length === 0 && (
                    <div className="col-span-full py-4 text-center text-xs text-slate-400">
                      未检索到匹配标签，可在上方直接新建并自动勾选
                    </div>
                  )}
                </div>
                <p className="text-[10px] text-slate-400 font-medium font-sans leading-relaxed">
                  {batchGroupForm.mode === "append" 
                    ? "追加模式说明：所选频道如果原本不属于这些标签，会被追加进去，原有的其他标签关系会被完整保留。" 
                    : batchGroupForm.mode === "replace"
                    ? "覆盖替换说明：所选频道原有的所有标签关系都将被清除，仅归属于在这个选择框里勾选的新标签。"
                    : "批量移出说明：从所选频道中批量移除在下方勾选的这些标签（其它没勾选的标签会被保留）。若频道脱离了全部标签，将自动分配至默认标签。"}
                </p>
              </div>

              <div className="flex gap-3 pt-3">
                <button 
                  type="button" 
                  onClick={() => setIsBatchGroupModalOpen(false)}
                  className="w-1/3 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl cursor-pointer text-center font-bold"
                >
                  取消
                </button>
                <button 
                  type="submit" 
                  className="w-2/3 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-slate-50 rounded-xl cursor-pointer text-center font-bold shadow-md shadow-indigo-150"
                >
                  确认批量操作标签
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Dialog: Batch AI Enrichment */}
      {isBatchAiModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans" id="batch_ai_modal">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-5 flex flex-col animate-fade-in">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5 font-sans">
                <Sparkles className="w-4 h-4 text-purple-600" />
                批量 AI 智能补全 ({selectedChannelIds.length} 个频道)
              </h3>
              <button 
                className="text-slate-400 hover:text-slate-600 font-bold" 
                onClick={() => setIsBatchAiModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5 text-xs font-semibold text-slate-600">
              <div className="bg-purple-50/60 p-3 rounded-xl border border-purple-100 text-[11px] text-purple-800 space-y-1">
                <p className="font-bold flex items-center gap-1">
                  <Wand2 className="w-3.5 h-3.5 text-purple-600" />
                  智能补全工作流引擎
                </p>
                <p className="text-[10px] text-purple-600 font-normal leading-relaxed">
                  系统将依据频道中文名称，按「本地蜻蜓FM全国电台知识库 ➔ 在线 Radio-Browser ➔ Gemini 大语言模型」多级管道精准检索并自动填充元数据。
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-slate-700 block font-bold">选择需要补全的字段:</label>
                <div className="space-y-2 bg-slate-50/70 p-3 rounded-xl border border-slate-200">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input type="checkbox" defaultChecked id="batch_field_logo" className="w-3.5 h-3.5 text-purple-600 rounded" />
                    <span className="text-[11px] text-slate-700 font-bold flex items-center gap-1">
                      <ImageIcon className="w-3 h-3 text-purple-600" />
                      电台台标 (Logo)
                    </span>
                    <span className="text-[10px] text-slate-400 font-normal ml-auto">仅在原台标为空时补全</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input type="checkbox" defaultChecked id="batch_field_category" className="w-3.5 h-3.5 text-purple-600 rounded" />
                    <span className="text-[11px] text-slate-700 font-bold flex items-center gap-1">
                      <TagIcon className="w-3 h-3 text-emerald-600" />
                      电台分类与分组 (Category)
                    </span>
                    <span className="text-[10px] text-slate-400 font-normal ml-auto">自动匹配或创建标签</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input type="checkbox" defaultChecked id="batch_field_description" className="w-3.5 h-3.5 text-purple-600 rounded" />
                    <span className="text-[11px] text-slate-700 font-bold">电台简介 (Description)</span>
                    <span className="text-[10px] text-slate-400 font-normal ml-auto">生成特色介绍</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input type="checkbox" defaultChecked id="batch_field_frequency" className="w-3.5 h-3.5 text-purple-600 rounded" />
                    <span className="text-[11px] text-slate-700 font-bold">广播频率与别名 (Frequency & Alias)</span>
                  </label>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button 
                  type="button" 
                  onClick={() => setIsBatchAiModalOpen(false)}
                  disabled={batchAiLoading}
                  className="w-1/3 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl cursor-pointer text-center font-bold"
                >
                  取消
                </button>
                <button 
                  type="button" 
                  disabled={batchAiLoading}
                  onClick={() => {
                    const fields: string[] = [];
                    if ((document.getElementById("batch_field_logo") as HTMLInputElement)?.checked) fields.push("logo");
                    if ((document.getElementById("batch_field_category") as HTMLInputElement)?.checked) fields.push("category");
                    if ((document.getElementById("batch_field_description") as HTMLInputElement)?.checked) fields.push("description");
                    if ((document.getElementById("batch_field_frequency") as HTMLInputElement)?.checked) {
                      fields.push("frequency");
                      fields.push("alias");
                    }
                    handleBatchAiEnrich(fields.length > 0 ? fields : ["logo", "category", "description"]);
                  }}
                  className="w-2/3 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white rounded-xl cursor-pointer text-center font-bold shadow-md flex items-center justify-center gap-1.5"
                >
                  {batchAiLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      AI 智能处理中...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      开始批量补全 ({selectedChannelIds.length} 个)
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Dialog: Import Sync Subscription backup JSON file or text */}
      {isImportSubscriptionsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4" id="import_subscriptions_modal">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-5 flex flex-col animate-fade-in animate-scale-up">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5 font-sans">
                <Upload className="w-4 h-4 text-violet-600" /> 导入 GitHub 周期同步订阅配置
              </h3>
              <button className="text-slate-400 hover:text-slate-600 font-bold font-sans" onClick={()=>setIsImportSubscriptionsOpen(false)}>✕</button>
            </div>
            
            <form onSubmit={handleImportSubscriptions} className="space-y-4 text-xs font-semibold text-slate-600">
              <div className="space-y-1.5 bg-slate-50 p-3 rounded-xl border border-slate-150">
                <label className="text-slate-700 font-bold block mb-1">导入模式 (Import Strategy)</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input 
                      type="radio"
                      checked={importSubscriptionsMerge === true}
                      onChange={() => setImportSubscriptionsMerge(true)}
                      className="text-indigo-600 focus:ring-indigo-500 rounded-full"
                    />
                    <span>增量合并校验</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input 
                      type="radio" 
                      checked={importSubscriptionsMerge === false}
                      onChange={() => setImportSubscriptionsMerge(false)}
                      className="text-indigo-600 focus:ring-rose-500 rounded-full"
                    />
                    <span className="text-rose-600 font-bold hover:text-rose-800">完全覆盖抹平 (Overwrite)</span>
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-700 font-bold">粘贴订阅 JSON 备份文本或上传本地备份文件 *</label>
                
                {/* File input directly in modal */}
                <div className="flex items-center justify-center w-full">
                  <label className="flex flex-col items-center justify-center w-full h-28 border-2 border-slate-200 border-dashed rounded-xl cursor-pointer bg-slate-50/50 hover:bg-slate-100/50 hover:border-violet-300 transition-all">
                    <div className="flex flex-col items-center justify-center pt-3 pb-3">
                      <Upload className="w-6 h-6 text-violet-500 mb-1" />
                      <p className="mb-0.5 text-[11px] text-slate-600"><span className="font-bold text-violet-600 hover:underline">点击选择本地 JSON 备份文件</span></p>
                      <p className="text-[9px] text-slate-400">仅限 JSON 格式的订阅源配置文件 (.json)</p>
                    </div>
                    <input 
                      type="file" 
                      accept=".json,application/json" 
                      className="hidden" 
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (evt) => {
                            const result = evt.target?.result;
                            if (typeof result === "string") {
                              setImportSubscriptionsContent(result);
                              showFeedback("success", `成功读取文件, 共 ${file.size} 字节`);
                            }
                          };
                          reader.readAsText(file);
                        }
                      }}
                    />
                  </label>
                </div>
                
                <textarea 
                  required
                  rows={8}
                  value={importSubscriptionsContent}
                  onChange={(e)=>setImportSubscriptionsContent(e.target.value)}
                  placeholder='如: [{"name":"央视源", "url":"https://raw.githubusercontent.com/...", "type":"m3u", "autoSync":true, "syncInterval":12}]'
                  className="w-full text-[10px] p-3 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none font-mono text-slate-700 leading-normal"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button 
                  type="button" 
                  onClick={()=>setIsImportSubscriptionsOpen(false)}
                  className="w-1/3 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl cursor-pointer text-center font-bold"
                >
                  取消
                </button>
                <button 
                  type="submit" 
                  className="w-2/3 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-slate-50 rounded-xl cursor-pointer text-center font-bold animate-pulse-once"
                >
                  解析并完成订阅导入
                </button>
              </div>
            </form>
          </div>
        </div>
      )}




       {/* 3.2.  */}
      {isBatchSourceModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans" id="batch_source_modal">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-5 flex flex-col animate-fade-in">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-800">批量修改 {selectedSourceIds.length} 条播放线路的属性</h3>
              <button 
                className="text-slate-400 hover:text-slate-600 font-bold" 
                onClick={() => setIsBatchSourceModalOpen(false)}
              >
                ✕
              </button>
            </div>
            
            <form onSubmit={handleBatchSourceUpdateSubmit} className="space-y-4 text-xs font-semibold text-slate-600">
              <div className="space-y-3">
                

                                
                <p className="text-[10px] text-slate-400 font-medium font-sans mt-2 leading-relaxed">
                  提示：留空或选择默认选项的属性将不会覆盖原有信息，只有填写好的值才会批量应用覆盖。
                </p>
              </div>

              <div className="flex gap-3 pt-3">
                <button 
                  type="button" 
                  onClick={() => setIsBatchSourceModalOpen(false)}
                  className="w-1/3 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-605 rounded-xl cursor-pointer text-center font-bold"
                >
                  取消
                </button>
                <button 
                  type="submit" 
                  className="w-2/3 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-slate-50 rounded-xl cursor-pointer text-center font-bold shadow-md shadow-indigo-150"
                >
                  确认批量应用修改
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3.3.  */}
      {isBatchGlobalSourceModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans" id="batch_global_source_modal">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-5 flex flex-col animate-fade-in">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-800">全域批量修改 {selectedGlobalSourceIds.length} 条播放线路属性</h3>
              <button 
                className="text-slate-400 hover:text-slate-600 font-bold" 
                onClick={() => setIsBatchGlobalSourceModalOpen(false)}
              >
                ✕
              </button>
            </div>
            
            <form onSubmit={handleGlobalBatchUpdateSubmit} className="space-y-4 text-xs font-semibold text-slate-600">
              <div className="space-y-3">
                

                
                <div className="space-y-1.5">
                  <label className="text-slate-700 block">线路可用状态 (Status)</label>
                  <select
                    value={batchGlobalSourceForm.status}
                    onChange={(e) => setBatchGlobalSourceForm({ ...batchGlobalSourceForm, status: e.target.value })}
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl bg-slate-50 focus:outline-none focus:border-indigo-500 font-bold"
                  >
                    <option value="">-- 保持原样 (不作修改) --</option>
                    <option value="active">🟢 保持健康/活跃 (Active)</option>
                    <option value="inactive">🔴 设为故障/失效 (Inactive)</option>
                    <option value="checking">🟡 设为正在测速中 (Checking)</option>
                    <option value="unknown">⚪ 设为未知状态 (Unknown)</option>
                  </select>
                </div>
                
                <p className="text-[10px] text-slate-400 font-medium font-sans mt-2 leading-relaxed">
                  提示：留空或选择默认选项的属性将不会覆盖原有信息，只有指定好的属性值才会批量应用覆盖到所有选定线路。
                </p>
              </div>

              <div className="flex gap-3 pt-3">
                <button 
                  type="button" 
                  onClick={() => setIsBatchGlobalSourceModalOpen(false)}
                  className="w-1/3 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-605 rounded-xl cursor-pointer text-center font-bold"
                >
                  取消
                </button>
                <button 
                  type="submit" 
                  className="w-2/3 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-slate-50 rounded-xl cursor-pointer text-center font-bold shadow-md shadow-indigo-150"
                >
                  确认批量应用修改
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isSettingPasswordModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4" id="security_password_modal">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 flex flex-col space-y-5 animate-fade-in">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-indigo-600" />
                <h3 className="text-sm font-extrabold text-slate-800">安全密码校验保护设置</h3>
              </div>
              <button 
                className="text-slate-400 hover:text-slate-600 font-bold transition text-xs" 
                onClick={() => setIsSettingPasswordModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed font-semibold">
              启用密码校验保护后，管理及写入操作需要验证，这有助于保障您的 电台 频道及配置文件不受随意篡改。
            </p>

            <form onSubmit={handleUpdatePassword} className="space-y-4 text-xs font-semibold text-slate-600">
              {isAuthRequired && (
                <div className="space-y-1.5">
                  <label className="block text-slate-700">当前校验密码 *</label>
                  <input 
                    type="password"
                    required
                    value={passwordForm.oldPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, oldPassword: e.target.value })}
                    placeholder="请输入您当前的管理密码"
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-slate-700">新安全密码 (留空则代表取消密码保卫)</label>
                <input 
                  type="password"
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                  placeholder="留空表示取消保护"
                  className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none"
                />
              </div>

              {passwordForm.newPassword && (
                <div className="space-y-1.5 animate-slide-in">
                  <label className="block text-slate-700">确认新安全密码 *</label>
                  <input 
                    type="password"
                    required
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                    placeholder="请再次属实输入新密码"
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-indigo-500 bg-slate-50 focus:outline-none"
                  />
                </div>
              )}

              <div className="flex gap-2.5 pt-2">
                <button 
                  type="button"
                  onClick={() => setIsSettingPasswordModalOpen(false)}
                  className="w-1/3 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl transition text-center text-xs font-bold"
                >
                  取消
                </button>
                <button 
                  type="submit"
                  className="w-2/3 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition text-center text-xs font-bold shadow-md shadow-indigo-100"
                >
                  保存设置
                </button>
              </div>
            </form>

            {isAuthRequired && (
              <div className="border-t border-slate-100 pt-4 flex flex-col items-center">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="py-2 px-4 border border-rose-100 hover:bg-rose-50 text-rose-600 rounded-xl text-xs font-bold transition flex items-center gap-2"
                >
                  Lock
                  🔒 立即锁定并退出管理会话
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Dialog: Merge Channels (Select Base Channel) */}
      {isMergeModalOpen && (
        <div className="fixed inset-0 z-[95] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans" id="merge_channels_modal">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-150 flex flex-col animate-fade-in font-sans max-h-[90vh]">
            <div className="flex justify-between items-center px-6 py-5 border-b border-slate-100 flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                  <GitMerge className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800">合并多个电台频道</h3>
                  <p className="text-[11px] text-slate-500 font-medium">请选择一个电台作为【基础电台】</p>
                </div>
              </div>
              <button 
                type="button" 
                className="text-slate-400 hover:text-slate-600 font-bold p-1 rounded-lg hover:bg-slate-50 transition cursor-pointer" 
                onClick={() => setIsMergeModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {/* Merge Rule Hint Banner */}
              <div className="bg-indigo-50/80 border border-indigo-100 rounded-xl p-3.5 text-xs text-indigo-900 space-y-1.5 leading-relaxed">
                <div className="font-bold flex items-center gap-1.5 text-indigo-950">
                  <Info className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  合并规则说明：
                </div>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-indigo-800 font-medium pl-1">
                  <li><strong className="text-indigo-950 font-bold">基础电台有效数据保留</strong>：基础电台的名称、已有有效 Logo 图标、简介、EPG ID、蜻蜓FM ID、省市分类等属性完整保留，不会被覆盖。</li>
                  <li><strong className="text-indigo-950 font-bold">全量合入直播源</strong>：其他电台的所有直播播放线路将全量合并并去重合入基础电台。</li>
                  <li><strong className="text-indigo-950 font-bold">按需补全空缺属性</strong>：其他电台的属性只有在基础电台对应字段为空的情况下才会被合入填补。</li>
                  <li><strong className="text-indigo-950 font-bold">保留别名索引</strong>：其他电台的名称将作为基础电台的搜索“别名”保留。</li>
                </ul>
              </div>

              {/* Channel Candidates Selection List */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 block">
                  待合并电台列表（点击选择作为基础电台，共 {selectedChannelIds.length} 个）：
                </label>
                <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                  {channels
                    .filter(ch => selectedChannelIds.includes(ch.id))
                    .map(ch => {
                      const isBase = mergeBaseChannelId === ch.id;
                      const sourceCount = ch.sources ? ch.sources.length : 0;
                      return (
                        <div
                          key={ch.id}
                          onClick={() => setMergeBaseChannelId(ch.id)}
                          className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3.5 ${
                            isBase
                              ? "bg-indigo-50/60 border-indigo-500 ring-2 ring-indigo-500/20 shadow-xs"
                              : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50"
                          }`}
                        >
                          {/* Radio Checkbox */}
                          <div className="pt-0.5 shrink-0">
                            <div className={`w-4 h-4 rounded-full border flex items-center justify-center transition ${
                              isBase ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white"
                            }`}>
                              {isBase && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                            </div>
                          </div>

                          {/* Channel Logo */}
                          <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center">
                            {ch.logo ? (
                              <img src={ch.logo} alt={ch.name} className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }} />
                            ) : (
                              <Radio className="w-5 h-5 text-slate-400" />
                            )}
                          </div>

                          {/* Channel Details */}
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-extrabold text-xs text-slate-800 truncate">{ch.name}</span>
                              {isBase ? (
                                <span className="bg-indigo-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full shrink-0 shadow-xs">
                                  ⭐ 基础电台 (主频道)
                                </span>
                              ) : (
                                <span className="bg-slate-100 text-slate-500 text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">
                                  合入源电台
                                </span>
                              )}
                            </div>

                            {/* Metadata Badges */}
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                              <span className="bg-slate-100 px-1.5 py-0.5 rounded font-mono font-bold text-slate-600">
                                📶 {sourceCount} 条直播源
                              </span>
                              {ch.epgId && (
                                <span className="bg-slate-100 px-1.5 py-0.5 rounded font-mono text-slate-600 truncate max-w-[120px]">
                                  EPG: {ch.epgId}
                                </span>
                              )}
                              {ch.qingtingId && (
                                <span className="bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded font-mono font-bold">
                                  蜻蜓ID: {ch.qingtingId}
                                </span>
                              )}
                              {ch.radioCnId && (
                                <span className="bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded font-mono font-bold">
                                  云听ID: {ch.radioCnId}
                                </span>
                              )}
                              {ch.ximalayaId && (
                                <span className="bg-orange-50 text-orange-700 px-1.5 py-0.5 rounded font-mono font-bold">
                                  喜马ID: {ch.ximalayaId}
                                </span>
                              )}
                              {ch.cnrId && (
                                <span className="bg-rose-50 text-rose-700 px-1.5 py-0.5 rounded font-mono font-bold">
                                  央广ID: {ch.cnrId}
                                </span>
                              )}
                              {(ch.province || ch.city) && (
                                <span className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-600">
                                  📍 {[ch.province, ch.city].filter(Boolean).join(" ")}
                                </span>
                              )}
                              {ch.category && (
                                <span className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-600">
                                  🏷️ {ch.category}
                                </span>
                              )}
                            </div>

                            {ch.description && (
                              <p className="text-[10px] text-slate-400 truncate mt-0.5 font-medium">
                                简介: {ch.description}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Merge Outcome Preview Box */}
              {(() => {
                const baseCh = channels.find(c => c.id === mergeBaseChannelId);
                const otherChs = channels.filter(c => selectedChannelIds.includes(c.id) && c.id !== mergeBaseChannelId);
                const totalSourcesCount = channels
                  .filter(c => selectedChannelIds.includes(c.id))
                  .reduce((acc, c) => acc + (c.sources ? c.sources.length : 0), 0);

                if (!baseCh) return null;

                return (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
                    <div className="font-bold text-slate-700 flex items-center justify-between">
                      <span>合并结果预览</span>
                      <span className="text-[11px] font-normal text-slate-500">
                        {otherChs.length} 个电台将被合入此基础电台
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                      <div className="bg-white p-2 rounded-lg border border-slate-150">
                        <span className="text-slate-400 block text-[10px]">基础频道名称 (保留)</span>
                        <span className="font-bold text-indigo-700 truncate block">{baseCh.name}</span>
                      </div>
                      <div className="bg-white p-2 rounded-lg border border-slate-150">
                        <span className="text-slate-400 block text-[10px]">合入直播源总计</span>
                        <span className="font-bold text-slate-800 block">{totalSourcesCount} 条（自动去重优化）</span>
                      </div>
                      <div className="bg-white p-2 rounded-lg border border-slate-150 col-span-2">
                        <span className="text-slate-400 block text-[10px]">合入别名列表</span>
                        <span className="text-slate-700 block truncate">
                          {otherChs.map(c => c.name).join("、") || "无"}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/50 rounded-b-2xl">
              <button
                type="button"
                onClick={() => setIsMergeModalOpen(false)}
                disabled={isMergingChannels}
                className="px-4 py-2 border border-slate-200 hover:bg-slate-100 text-slate-600 text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="button"
                onClick={executeChannelMerge}
                disabled={isMergingChannels || !mergeBaseChannelId}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-md shadow-indigo-100 flex items-center gap-1.5 disabled:opacity-50"
              >
                <GitMerge className="w-3.5 h-3.5" />
                {isMergingChannels ? "正在合并处理中..." : "确认合并为该基础电台"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Dialog: Batch Province Auto-Tagging */}
      {isBatchProvinceModalOpen && (
        <div className="fixed inset-0 z-[96] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans" id="batch_province_modal">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-150 flex flex-col animate-fade-in font-sans max-h-[90vh]">
            <div className="flex justify-between items-center px-6 py-5 border-b border-slate-100 flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center font-bold">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800">批量分析电台并打省名标签</h3>
                  <p className="text-[11px] text-slate-500 font-medium">智能识别全国省市台归属并打上标准省份标签</p>
                </div>
              </div>
              <button 
                type="button" 
                className="text-slate-400 hover:text-slate-600 font-bold p-1 rounded-lg hover:bg-slate-50 transition cursor-pointer" 
                onClick={() => setIsBatchProvinceModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1 font-sans">
              <div className="p-3.5 bg-teal-50/60 rounded-xl border border-teal-100 text-xs text-teal-900 space-y-1.5 leading-relaxed font-sans">
                <p className="font-bold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                  智能省市分析打标原理
                </p>
                <p className="text-[11px] text-teal-800/90 font-medium">
                  基于电台名称（如“浙江之声”、“广州交通台”）、台标归属、城市别称对照字典（含全国所有地级市和简称别名）以及蜻蜓FM电台库，智能推断电台省份与城市，自动将电台归入对应省份标签（如“浙江”、“广东”等），并补全电台的省份和城市属性。
                </p>
              </div>

              {/* Scope selection */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 block">分析范围</label>
                <div className="space-y-2">
                  {selectedChannelIds.length > 0 && (
                    <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50 transition">
                      <input
                        type="radio"
                        name="batchProvinceTarget"
                        checked={batchProvinceTarget === "selected"}
                        onChange={() => setBatchProvinceTarget("selected")}
                        className="text-teal-600 focus:ring-teal-500 w-4 h-4"
                      />
                      <div>
                        <p className="text-xs font-bold text-slate-800">仅分析当前已选中的频道</p>
                        <p className="text-[10px] text-slate-400 font-medium">共选中 {selectedChannelIds.length} 个电台频道</p>
                      </div>
                    </label>
                  )}
                  <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50 transition">
                    <input
                      type="radio"
                      name="batchProvinceTarget"
                      checked={batchProvinceTarget === "all"}
                      onChange={() => setBatchProvinceTarget("all")}
                      className="text-teal-600 focus:ring-teal-500 w-4 h-4"
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-800">分析全部电台频道</p>
                      <p className="text-[10px] text-slate-400 font-medium">全库共 {channels.length} 个电台频道</p>
                    </div>
                  </label>
                </div>
              </div>

              {/* Overwrite option */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={batchProvinceOverwrite}
                    onChange={(e) => setBatchProvinceOverwrite(e.target.checked)}
                    className="rounded text-teal-600 focus:ring-teal-500 w-3.5 h-3.5 border-slate-300"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-700">覆盖已存在的省份标签</span>
                    <p className="text-[10px] text-slate-400 font-medium">默认未勾选：仅为尚未被打上省名标签的电台进行识别补齐，不修改已有省份</p>
                  </div>
                </label>
              </div>

              {/* Results display if executed */}
              {batchProvinceResult && (
                <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs">
                    <CheckCircle className="w-4 h-4 text-emerald-600" />
                    <span>打标完成！</span>
                  </div>
                  <p className="text-xs text-emerald-700 font-medium">{batchProvinceResult.message}</p>
                  {batchProvinceResult.details && batchProvinceResult.details.length > 0 && (
                    <div className="mt-2 max-h-36 overflow-y-auto border border-emerald-100 rounded-lg bg-white/80 p-2 space-y-1">
                      <p className="text-[10px] font-bold text-slate-500 mb-1">部分成功识别明细 (前50条):</p>
                      {batchProvinceResult.details.map((item: any, idx: number) => (
                        <div key={idx} className="text-[11px] flex items-center justify-between py-0.5 border-b border-slate-100 last:border-b-0">
                          <span className="font-semibold text-slate-800 truncate max-w-[200px]">{item.name}</span>
                          <span className="text-teal-700 font-bold bg-teal-50 px-1.5 py-0.2 rounded border border-teal-100">
                            📍 {item.province} {item.city}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2.5 px-6 py-4 bg-slate-50 border-t border-slate-100 rounded-b-2xl">
              <button
                type="button"
                onClick={() => setIsBatchProvinceModalOpen(false)}
                className="px-4 py-2 border border-slate-200 hover:bg-slate-100 text-slate-600 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                {batchProvinceResult ? "关闭" : "取消"}
              </button>
              <button
                type="button"
                onClick={handleBatchProvinceTag}
                disabled={isBatchProvinceProcessing}
                className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-md shadow-teal-100 flex items-center gap-1.5 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isBatchProvinceProcessing ? "正在智能分析打标中..." : "开始智能打标"}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmModal && confirmModal.isOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4" id="confirm_modal_popup">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-150 space-y-4 flex flex-col animate-fade-in animate-duration-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-black text-slate-800">{confirmModal.title}</h3>
            </div>
            <p className="text-xs text-slate-500 font-semibold leading-relaxed">{confirmModal.message}</p>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="w-1/2 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs rounded-xl font-bold cursor-pointer transition text-center"
              >
                取消
              </button>
              <button
                type="button"
                onClick={confirmModal.onConfirm}
                className="w-1/2 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs rounded-xl font-bold cursor-pointer transition text-center shadow-lg shadow-rose-600/10"
              >
                确认继续
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preset Channel Logo Knowledge Base Browser Modal */}
      {isPresetLogoModalOpen && (
        <div 
          className="fixed inset-0 z-[105] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 select-none"
          id="preset_logo_browser_modal"
          onClick={() => setIsPresetLogoModalOpen(false)}
        >
          <div 
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-fade-in animate-duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-slate-50 to-indigo-50/40 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-800 text-sm sm:text-base flex items-center gap-2">
                    预置频道台标信息库
                    <span className="text-[11px] font-bold text-indigo-700 bg-indigo-100/80 px-2 py-0.5 rounded-full">
                      收录 {PRESET_LOGOS.length} 个官方高清台标
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium">
                    涵盖央视频道、各省卫视、港澳台、国际名台及全国广播电台官方高清透明图库
                  </p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setIsPresetLogoModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                title="关闭"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Toolbar: Search input & Category pills */}
            <div className="p-4 border-b border-slate-100 bg-slate-50/50 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input 
                  type="text"
                  value={presetLogoSearch}
                  onChange={(e) => setPresetLogoSearch(e.target.value)}
                  placeholder="快速检索台标：支持中文名称、拼音缩写、频道呼号（如 CCTV-1, 湖南卫视, 翡翠台, BBC, 动感101）..."
                  className="w-full pl-10 pr-9 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500 shadow-2xs font-sans"
                  autoFocus
                />
                {presetLogoSearch && (
                  <button
                    type="button"
                    onClick={() => setPresetLogoSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Categories horizontal scroll tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
                {PRESET_CATEGORIES.map((cat) => {
                  const isActive = presetLogoCategory === cat.key;
                  const count = cat.key === "all" ? PRESET_LOGOS.length : PRESET_LOGOS.filter(p => p.category === cat.key).length;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setPresetLogoCategory(cat.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
                        isActive 
                          ? "bg-indigo-600 text-white shadow-xs" 
                          : "bg-white text-slate-600 border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50"
                      }`}
                    >
                      <span>{cat.label}</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isActive ? "bg-indigo-700 text-indigo-100" : "bg-slate-100 text-slate-500"}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Results Grid */}
            <div className="flex-1 overflow-y-auto p-4 max-h-[55vh]">
              {filteredPresetLogos.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-12 text-slate-400 space-y-2">
                  <ImageIcon className="w-12 h-12 stroke-[1] text-slate-300" />
                  <p className="text-xs font-bold text-slate-600">未检索到与「{presetLogoSearch}」匹配的预置台标</p>
                  <p className="text-[11px] text-slate-400">可尝试简短关键词、拼音或直接在输入框粘贴自定义台标 URL 直链</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {filteredPresetLogos.map((item) => {
                    const isCurrentFormLogo = channelForm.logo === item.logo;
                    return (
                      <div
                        key={item.id}
                        onClick={() => {
                          setChannelForm(prev => ({
                            ...prev,
                            logo: item.logo,
                            name: prev.name.trim() ? prev.name : item.name,
                            frequency: prev.frequency || item.frequency || ""
                          }));
                          showFeedback("success", `已采纳「${item.name}」台标`);
                          setIsPresetLogoModalOpen(false);
                        }}
                        className={`p-3 rounded-xl border flex flex-col items-center text-center gap-2 cursor-pointer transition relative group ${
                          isCurrentFormLogo 
                            ? "bg-indigo-50/80 border-indigo-500 ring-2 ring-indigo-200 shadow-xs" 
                            : "bg-white border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/30 hover:shadow-sm"
                        }`}
                        title="点击直接采用此台标"
                      >
                        {/* Logo Box */}
                        <div className="w-14 h-14 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center p-1 overflow-hidden relative shadow-2xs group-hover:scale-105 transition-transform duration-150">
                          <img 
                            src={item.logo} 
                            alt={item.name} 
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = DEFAULT_FALLBACK_LOGO_SVG;
                            }}
                          />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEnlargedLogo({
                                url: item.logo,
                                title: `${item.name} - 预置高清台标`,
                                subtitle: `${item.categoryLabel} ${item.frequency ? `· ${item.frequency}` : ""}`
                              });
                            }}
                            className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white"
                            title="放大查看原图"
                          >
                            <ZoomIn className="w-4 h-4 drop-shadow-xs" />
                          </button>
                        </div>

                        {/* Title & Badge */}
                        <div className="w-full min-w-0 space-y-0.5">
                          <p className="font-bold text-xs text-slate-800 truncate" title={item.name}>
                            {item.name}
                          </p>
                          <div className="flex items-center justify-center gap-1 flex-wrap">
                            <span className="text-[9px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-100">
                              {item.categoryLabel}
                            </span>
                            {item.frequency && (
                              <span className="text-[9px] font-mono text-slate-500 bg-slate-100 px-1 py-0.2 rounded">
                                {item.frequency}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Selected Indicator */}
                        {isCurrentFormLogo && (
                          <div className="absolute top-1.5 right-1.5 bg-indigo-600 text-white rounded-full p-0.5 shadow-2xs">
                            <Check className="w-3 h-3" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs">
              <span className="text-slate-500 text-[11px]">
                💡 提示：点击任意台标卡片即可自动应用；台标均通过高速 CDN 加载，并已内置自适应防闪烁容灾。
              </span>
              <button
                type="button"
                onClick={() => setIsPresetLogoModalOpen(false)}
                className="px-4 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer shrink-0"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Enlarged Channel Logo Lightbox Modal */}
      {enlargedLogo && (
        <div 
          className="fixed inset-0 z-[110] bg-slate-950/85 backdrop-blur-md flex flex-col items-center justify-center p-3 sm:p-6 select-none transition-all duration-200"
          id="enlarged_logo_lightbox"
          onClick={() => setEnlargedLogo(null)}
        >
          {/* Lightbox Modal Window */}
          <div 
            className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-2xl w-full flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-slate-900/95 border-b border-slate-800 gap-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-xl bg-indigo-950/80 flex items-center justify-center text-indigo-400 shrink-0 border border-indigo-800/60">
                  <ImageIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-bold text-white truncate flex items-center gap-1.5">
                    {enlargedLogo.title || "电台高清台标"}
                    <span className="text-[10px] text-indigo-300 font-semibold bg-indigo-950 border border-indigo-700 px-1.5 py-0.5 rounded">高清台标</span>
                  </h3>
                  {enlargedLogo.subtitle && (
                    <p className="text-[10px] text-slate-400 truncate mt-0.5">{enlargedLogo.subtitle}</p>
                  )}
                </div>
              </div>

              {/* Header Actions */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(enlargedLogo.url);
                    showFeedback("success", "台标图片地址已复制！");
                  }}
                  className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1 transition cursor-pointer border border-slate-700 active:scale-95"
                  title="复制图片链接"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline text-[11px]">复制链接</span>
                </button>
                <a
                  href={enlargedLogo.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1 transition cursor-pointer border border-slate-700 active:scale-95"
                  title="在新窗口查看原图"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline text-[11px]">原图</span>
                </a>
                <button
                  type="button"
                  onClick={() => setEnlargedLogo(null)}
                  className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-800 hover:bg-rose-950/80 text-slate-400 hover:text-rose-300 border border-slate-700 transition cursor-pointer active:scale-95"
                  title="关闭 (Esc)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Logo Viewer Stage */}
            <div className="relative w-full h-72 sm:h-96 flex items-center justify-center overflow-hidden p-6 select-none">
              {/* Configurable Canvas Background */}
              <div className={`absolute inset-0 transition-colors duration-200 ${
                logoBgMode === "checkered" 
                  ? "bg-[linear-gradient(45deg,#1e293b_25%,transparent_25%),linear-gradient(-45deg,#1e293b_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#1e293b_75%),linear-gradient(-45deg,transparent_75%,#1e293b_75%)] bg-[size:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0px] bg-slate-950"
                  : logoBgMode === "dark" 
                    ? "bg-slate-950" 
                    : "bg-white"
              }`} />

              {/* Centered Scalable Logo */}
              <div className="relative z-10 flex items-center justify-center w-full h-full max-w-full max-h-full">
                <img
                  src={enlargedLogo.url}
                  alt={enlargedLogo.title}
                  referrerPolicy="no-referrer"
                  style={{ transform: `scale(${logoZoomScale})` }}
                  className="max-h-full max-w-full object-contain transition-transform duration-150 drop-shadow-md pointer-events-none"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = DEFAULT_FALLBACK_LOGO_SVG;
                  }}
                />
              </div>
            </div>

            {/* Bottom Controls Bar */}
            <div className="px-4 py-3 bg-slate-900/95 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              {/* Background mode switcher */}
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <span className="text-[10px] font-bold text-slate-400 px-1.5 hidden sm:inline">背景:</span>
                <button
                  type="button"
                  onClick={() => setLogoBgMode("checkered")}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition flex items-center gap-1 cursor-pointer ${
                    logoBgMode === "checkered" ? "bg-indigo-600 text-white shadow-xs" : "text-slate-400 hover:text-white"
                  }`}
                  title="透明度棋盘格背景 (便于观察带透明通道的浅色或深色台标)"
                >
                  <Grid className="w-3 h-3" />
                  <span>棋盘格</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLogoBgMode("dark")}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition flex items-center gap-1 cursor-pointer ${
                    logoBgMode === "dark" ? "bg-indigo-600 text-white shadow-xs" : "text-slate-400 hover:text-white"
                  }`}
                  title="深色背景"
                >
                  <Moon className="w-3 h-3" />
                  <span>深色</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLogoBgMode("light")}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition flex items-center gap-1 cursor-pointer ${
                    logoBgMode === "light" ? "bg-indigo-600 text-white shadow-xs" : "text-slate-400 hover:text-white"
                  }`}
                  title="浅色背景"
                >
                  <Sun className="w-3 h-3" />
                  <span>浅色</span>
                </button>
              </div>

              {/* Zoom Controls */}
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setLogoZoomScale(prev => Math.max(0.4, Number((prev - 0.25).toFixed(2))))}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
                  title="缩小"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-mono text-slate-200 font-bold px-2 min-w-12 text-center">
                  {Math.round(logoZoomScale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setLogoZoomScale(prev => Math.min(3.5, Number((prev + 0.25).toFixed(2))))}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
                  title="放大"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLogoZoomScale(1)}
                  className="px-2.5 py-1 text-[10.5px] font-bold text-slate-400 hover:text-indigo-300 hover:bg-slate-800 rounded-lg transition cursor-pointer"
                  title="重置缩放比例到 100%"
                >
                  100% 还原
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
