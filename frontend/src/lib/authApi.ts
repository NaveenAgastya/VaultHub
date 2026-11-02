// frontend/src/lib/authApi.ts
const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3001";

export interface User {
  id: string;
  email: string;
  name?: string;
  createdAt: string;
}

export interface UserFile {
  id: string;
  token: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  isEncrypted: boolean;
  status: string;
  downloadCount: number;
  maxDownloads: number | null;
  expiresAt: string;
  createdAt: string;
  shareUrl: string;
  group?: {
    id: string;
    name: string;
  } | null;
  user?: {
    name: string | null;
    email: string;
  } | null;
}

export interface UserProfileData {
  user: User;
  stats: {
    totalFiles: number;
    totalBytes: number;
    totalDownloads: number;
    groupCount: number;
  };
  files: UserFile[];
}

export interface GroupMemberItem {
  id: string;
  role: string;
  joinedAt: string;
  user: {
    id: string;
    name: string | null;
    email: string;
  };
}

export interface GroupItem {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  thresholdK: number;
  totalMembersN: number;
  createdAt: string;
  myRole: string;
  memberCount: number;
  fileCount: number;
  owner?: {
    id: string;
    name: string | null;
    email: string;
  } | null;
}

export interface GroupDetailsData {
  group: {
    id: string;
    name: string;
    code: string | null;
    description: string | null;
    thresholdK: number;
    totalMembersN: number;
    createdAt: string;
    owner?: {
      id: string;
      name: string | null;
      email: string;
    } | null;
    groupMembers: GroupMemberItem[];
    files: UserFile[];
  };
  myRole: string;
}

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("vh_auth_token");
}

export function setAuthToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    localStorage.setItem("vh_auth_token", token);
  } else {
    localStorage.removeItem("vh_auth_token");
  }
}

function getAuthHeaders(): HeadersInit {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

export async function registerUser(email: string, password: string, name?: string) {
  const res = await fetch(`${API_BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password, name }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error?.message || "Registration failed");
  }
  if (data.data?.token) {
    setAuthToken(data.data.token);
  }
  return data.data;
}

export async function loginUser(email: string, password: string) {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error?.message || "Login failed");
  }
  if (data.data?.token) {
    setAuthToken(data.data.token);
  }
  return data.data;
}

export async function logoutUser() {
  try {
    await fetch(`${API_BASE}/api/auth/logout`, {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // Ignore error
  }
  setAuthToken(null);
}

export async function fetchMe(): Promise<User | null> {
  const token = getAuthToken();
  if (!token) return null;

  try {
    const res = await fetch(`${API_BASE}/api/auth/me`, {
      headers: getAuthHeaders(),
      credentials: "include",
    });
    const data = await res.json();
    if (res.ok && data.success && data.data?.user) {
      return data.data.user;
    }
  } catch {
    // Session invalid
  }
  return null;
}

export async function fetchUserProfile(): Promise<UserProfileData> {
  const res = await fetch(`${API_BASE}/api/user/profile`, {
    headers: getAuthHeaders(),
    credentials: "include",
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error?.message || "Failed to load profile");
  }
  return data.data;
}

export async function deleteUserFile(token: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/user/files/${token}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
    credentials: "include",
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error?.message || "Failed to delete file");
  }
}

export async function fetchUserGroups(): Promise<GroupItem[]> {
  const res = await fetch(`${API_BASE}/api/groups`, {
    headers: getAuthHeaders(),
    credentials: "include",
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error?.message || "Failed to load groups");
  }
  return data.data.groups;
}

export async function createGroup(params: {
  name: string;
  description?: string;
  thresholdK?: number;
  totalMembersN?: number;
}): Promise<GroupItem> {
  const res = await fetch(`${API_BASE}/api/groups`, {
    method: "POST",
    headers: getAuthHeaders(),
    credentials: "include",
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error?.message || "Failed to create group");
  }
  return data.data.group;
}

export async function joinGroup(code: string): Promise<GroupItem> {
  const res = await fetch(`${API_BASE}/api/groups/join`, {
    method: "POST",
    headers: getAuthHeaders(),
    credentials: "include",
    body: JSON.stringify({ code }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error?.message || "Failed to join group");
  }
  return data.data.group;
}

export async function fetchGroupDetails(groupId: string): Promise<GroupDetailsData> {
  const res = await fetch(`${API_BASE}/api/groups/${groupId}`, {
    headers: getAuthHeaders(),
    credentials: "include",
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error?.message || "Failed to load group details");
  }
  return data.data;
}

export async function shareFileToGroup(groupId: string, fileToken: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/groups/${groupId}/files`, {
    method: "POST",
    headers: getAuthHeaders(),
    credentials: "include",
    body: JSON.stringify({ fileToken }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error?.message || "Failed to share file to group");
  }
}

export async function leaveGroup(groupId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/groups/${groupId}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
    credentials: "include",
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error?.message || "Failed to leave group");
  }
}
