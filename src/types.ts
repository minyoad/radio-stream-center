export interface LiveSource {
  id: string;
  url: string;
  province: string;
  status: "active" | "inactive" | "unknown" | "checking";
  latency?: number;
  lastChecked?: string;
  clientProvinceReported?: string;
}

export interface Tag {
  id: string;
  name: string;
}

export type Group = Tag;

export interface Channel {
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
  aggregatorSourceId?: string;
  platformCount?: number;
  streamCount?: number;
  primaryStreamUrl?: string;
  allStreamUrls?: string[];
  sources: LiveSource[];
}

export interface SyncConfig {
  id: string;
  name: string;
  url: string;
  type: "m3u" | "txt";
  autoSync: boolean;
  syncInterval: number; // in hours
  lastSynced?: string;
  status: "success" | "failed" | "never";
  message?: string;
  disabled?: boolean;
  consecutiveFailures?: number;
  contentHash?: string;
  description?: string;
  category?: string;
}

export interface EpgSource {
  id: string;
  name: string;
  url: string;
  active: boolean;
  lastSynced?: string;
  status: "success" | "failed" | "never";
  message?: string;
}

export interface TestStatus {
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

export interface EpgProgram {
  time: string;
  title: string;
}

export interface EpgGuide {
  channelId: string;
  channelName: string;
  date: string;
  epgId: string;
  description?: string;
  province?: string;
  city?: string;
  category?: string;
  frequency?: string;
  gain?: number;
  isSimulated?: boolean;
  source?: string;
  qingtingId?: string;
  programs: EpgProgram[];
}
