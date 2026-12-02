import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Container,
  Card,
  Title,
  Text,
  Group,
  Stack,
  Button,
  Badge,
  SimpleGrid,
  ThemeIcon,
  Tabs,
  Modal,
  TextInput,
  Textarea,
  ActionIcon,
  Tooltip,
  Table,
  Paper,
  Divider,
  CopyButton,
  NumberInput,
  Progress,
  PasswordInput,
  Select,
  FileInput,
  Switch,
} from "@mantine/core";
import {
  Users,
  HardDrive,
  Download,
  Share2,
  Plus,
  LogIn,
  LogOut,
  Copy,
  Check,
  Trash2,
  ExternalLink,
  Shield,
  FileText,
  UserCheck,
  RefreshCw,
  ArrowUpRight,
  Key,
  Unlock,
  Sliders,
  Eye,
  EyeOff,
  Layers,
  UploadCloud,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";
import {
  fetchUserProfile,
  fetchUserGroups,
  createGroup,
  joinGroup,
  fetchGroupDetails,
  shareFileToGroup,
  leaveGroup,
  deleteUserFile,
  fetchFileShards,
  initializeFileShards,
  contributeFileShard,
  reconstructFileKey,
  updateGroupThreshold,
} from "../lib/authApi";
import type {
  UserProfileData,
  GroupItem,
  GroupDetailsData,
  UserFile,
  FileShardsData,
} from "../lib/authApi";
import { decryptFileAuto, encryptFile } from "../lib/crypto";
import { hashPasswordV2 } from "../lib/crypto.v2";
import {
  downloadBlobWithProgress,
  triggerDownloadFromBlob,
  triggerDownloadFromArrayBuffer,
} from "../lib/download";
import { requestUploadUrl, uploadFileToS3WithProgress } from "../lib/api";

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user, logout, isLoading: authLoading } = useAuth();

  const [profileData, setProfileData] = useState<UserProfileData | null>(null);
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals state
  const [createGroupOpened, setCreateGroupOpened] = useState(false);
  const [joinGroupOpened, setJoinGroupOpened] = useState(false);
  const [groupDetailsOpened, setGroupDetailsOpened] = useState(false);
  const [selectedGroupDetails, setSelectedGroupDetails] = useState<GroupDetailsData | null>(null);
  const [loadingGroupDetails, setLoadingGroupDetails] = useState(false);

  // Form states
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDesc, setNewGroupDesc] = useState("");
  const [newGroupThreshold, setNewGroupThreshold] = useState<number | string>(2);
  const [newGroupTotal, setNewGroupTotal] = useState<number | string>(3);
  const [joinCode, setJoinCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // File to group state
  const [shareFileToken, setShareFileToken] = useState("");

  // Shamir Secret Sharing modal states
  const [shamirModalOpened, setShamirModalOpened] = useState(false);
  const [selectedFileForShamir, setSelectedFileForShamir] = useState<UserFile | null>(null);
  const [shardsData, setShardsData] = useState<FileShardsData | null>(null);
  const [loadingShards, setLoadingShards] = useState(false);
  const [showMyShardKey, setShowMyShardKey] = useState(false);
  const [pasteShareInput, setPasteShareInput] = useState("");
  const [manualSharesList, setManualSharesList] = useState<string[]>([]);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [reconstructedPassword, setReconstructedPassword] = useState<string | null>(null);

  // Shamir Initialization modal
  const [initShamirOpened, setInitShamirOpened] = useState(false);
  const [initFileTarget, setInitFileTarget] = useState<UserFile | null>(null);
  const [initSelectedToken, setInitSelectedToken] = useState<string>("");
  const [initPassword, setInitPassword] = useState("");
  const [initThreshold, setInitThreshold] = useState<number | string>(2);

  // Group Threshold Settings modal
  const [groupThresholdOpened, setGroupThresholdOpened] = useState(false);
  const [editThresholdK, setEditThresholdK] = useState<number | string>(2);
  const [editTotalN, setEditTotalN] = useState<number | string>(3);

  // Group Vault Direct Upload Modal
  const [uploadModalOpened, setUploadModalOpened] = useState(false);
  const [uploadTargetGroupId, setUploadTargetGroupId] = useState<string>("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadWithShamir, setUploadWithShamir] = useState<boolean>(true);
  const [uploadPassword, setUploadPassword] = useState<string>("");
  const [uploadThresholdK, setUploadThresholdK] = useState<number | string>(2);
  const [uploadExpiryHours, setUploadExpiryHours] = useState<string>("24");
  const [isVaultUploading, setIsVaultUploading] = useState<boolean>(false);
  const [vaultUploadProgress, setVaultUploadProgress] = useState<number>(0);
  const [vaultUploadStage, setVaultUploadStage] = useState<string>("");

  // Check auth
  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/auth");
    }
  }, [user, authLoading, navigate]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [profile, userGroups] = await Promise.all([
        fetchUserProfile(),
        fetchUserGroups(),
      ]);
      setProfileData(profile);
      setGroups(userGroups);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load dashboard data";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user, loadData]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) {
      toast.error("Please enter a group name");
      return;
    }
    try {
      setIsSubmitting(true);
      await createGroup({
        name: newGroupName.trim(),
        description: newGroupDesc.trim() || undefined,
        thresholdK: Number(newGroupThreshold) || 2,
        totalMembersN: Number(newGroupTotal) || 3,
      });
      toast.success("Group vault created!");
      setCreateGroupOpened(false);
      setNewGroupName("");
      setNewGroupDesc("");
      loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to create group";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleJoinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) {
      toast.error("Please enter an invite code");
      return;
    }
    try {
      setIsSubmitting(true);
      await joinGroup(joinCode.trim());
      toast.success("Joined group vault successfully!");
      setJoinGroupOpened(false);
      setJoinCode("");
      loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to join group";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenGroupDetails = async (groupId: string) => {
    try {
      setLoadingGroupDetails(true);
      setGroupDetailsOpened(true);
      const details = await fetchGroupDetails(groupId);
      setSelectedGroupDetails(details);
      setEditThresholdK(details.group.thresholdK || 2);
      setEditTotalN(details.group.totalMembersN || details.group.groupMembers.length);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load group details";
      toast.error(msg);
      setGroupDetailsOpened(false);
    } finally {
      setLoadingGroupDetails(false);
    }
  };

  const handleShareFileToGroup = async (groupId: string) => {
    if (!shareFileToken) {
      toast.error("Please enter or select a file token");
      return;
    }
    try {
      let cleanToken = shareFileToken.trim();
      if (cleanToken.includes("/file/")) {
        const match = cleanToken.match(/\/file\/([a-zA-Z0-9_-]+)/);
        if (match) {
          cleanToken = match[1];
        }
      }
      await shareFileToGroup(groupId, cleanToken);
      toast.success("File added to group!");
      setShareFileToken("");
      const details = await fetchGroupDetails(groupId);
      setSelectedGroupDetails(details);
      loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to share file";
      toast.error(msg);
    }
  };

  const handleLeaveGroup = async (groupId: string) => {
    if (!window.confirm("Are you sure you want to leave or delete this group?")) return;
    try {
      await leaveGroup(groupId);
      toast.success("Group updated");
      setGroupDetailsOpened(false);
      loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to leave group";
      toast.error(msg);
    }
  };

  const handleDeleteFile = async (token: string, name: string) => {
    if (!window.confirm(`Are you sure you want to delete "${name}"?`)) return;
    try {
      await deleteUserFile(token);
      toast.success("File deleted");
      loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to delete file";
      toast.error(msg);
    }
  };

  // --- Shamir Handlers ---
  const handleOpenShamirModal = async (file: UserFile) => {
    if (!selectedGroupDetails) return;
    setSelectedFileForShamir(file);
    setManualSharesList([]);
    setPasteShareInput("");
    setReconstructedPassword(null);
    setShowMyShardKey(false);
    setShamirModalOpened(true);
    setLoadingShards(true);

    try {
      const data = await fetchFileShards(selectedGroupDetails.group.id, file.id);
      setShardsData(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load shards";
      toast.error(msg);
    } finally {
      setLoadingShards(false);
    }
  };

  const handleToggleContribute = async () => {
    if (!selectedGroupDetails || !selectedFileForShamir) return;
    try {
      const res = await contributeFileShard(selectedGroupDetails.group.id, selectedFileForShamir.id);
      toast.success(res.message || "Shard status updated");
      const updatedData = await fetchFileShards(selectedGroupDetails.group.id, selectedFileForShamir.id);
      setShardsData(updatedData);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to toggle shard contribution";
      toast.error(msg);
    }
  };

  const handleAddManualShare = () => {
    const raw = pasteShareInput.trim();
    if (!raw) return;
    if (manualSharesList.includes(raw)) {
      toast.error("Share already added");
      return;
    }
    setManualSharesList((prev) => [...prev, raw]);
    setPasteShareInput("");
    toast.success("Share token added!");
  };

  const handleRemoveManualShare = (idx: number) => {
    setManualSharesList((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleReconstructAndDecrypt = async () => {
    if (!selectedGroupDetails || !selectedFileForShamir || !shardsData) return;
    try {
      setIsDecrypting(true);
      const res = await reconstructFileKey(selectedGroupDetails.group.id, selectedFileForShamir.id, {
        shareStrings: manualSharesList,
      });

      setReconstructedPassword(res.reconstructedKey);
      toast.success(`Secret key reconstructed using ${res.sharesUsed} shares!`);

      // Zero-knowledge client-side decryption if encrypted
      if (res.file.isEncrypted && res.file.iv && res.file.salt) {
        toast("Downloading encrypted ciphertext from S3...", { icon: "📥" });
        const blob = await downloadBlobWithProgress(res.downloadUrl);
        const encryptedBytes = await blob.arrayBuffer();

        toast("Decrypting file with reconstructed key...", { icon: "🔐" });
        const decryptedBytes = await decryptFileAuto(
          encryptedBytes,
          res.reconstructedKey,
          res.file.salt,
          res.file.iv,
          res.file.sizeBytes || encryptedBytes.byteLength
        );

        triggerDownloadFromArrayBuffer(decryptedBytes, res.file.originalName, res.file.mimeType);
        toast.success(`"${res.file.originalName}" successfully decrypted and downloaded!`, {
          duration: 5000,
        });
      } else {
        // Direct download
        toast("Downloading file from storage...", { icon: "📥" });
        const blob = await downloadBlobWithProgress(res.downloadUrl);
        triggerDownloadFromBlob(blob, res.file.originalName);
        toast.success(`"${res.file.originalName}" downloaded successfully!`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Decryption or download failed";
      toast.error(msg);
    } finally {
      setIsDecrypting(false);
    }
  };

  const handleOpenUploadModal = (defaultGroupId?: string) => {
    const targetGroup =
      defaultGroupId ||
      selectedGroupDetails?.group.id ||
      (groups.length > 0 ? groups[0].id : "");
    setUploadTargetGroupId(targetGroup);
    const grp =
      groups.find((g) => g.id === targetGroup) ||
      (selectedGroupDetails?.group.id === targetGroup ? selectedGroupDetails.group : null);
    setUploadThresholdK(grp?.thresholdK || 2);
    setUploadFile(null);
    setUploadPassword("");
    setUploadWithShamir(Boolean(targetGroup));
    setUploadExpiryHours("24");
    setVaultUploadProgress(0);
    setVaultUploadStage("");
    setUploadModalOpened(true);
  };

  const handlePerformVaultUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      toast.error("Please select a file to upload");
      return;
    }
    if (!uploadTargetGroupId) {
      toast.error("Please select a target group vault");
      return;
    }
    const targetGrp =
      groups.find((g) => g.id === uploadTargetGroupId) ||
      (selectedGroupDetails?.group.id === uploadTargetGroupId ? selectedGroupDetails.group : null);
    const memberCount: number = targetGrp
      ? ("memberCount" in targetGrp
          ? (targetGrp as any).memberCount
          : "groupMembers" in targetGrp
          ? (targetGrp as any).groupMembers.length
          : (targetGrp as any).totalMembersN || 2)
      : 2;
    const kVal = Number(uploadThresholdK) || targetGrp?.thresholdK || 2;

    if (uploadWithShamir && kVal < 2) {
      toast.error("Threshold (k) must be at least 2");
      return;
    }
    if (uploadWithShamir && memberCount > 0 && kVal > memberCount) {
      toast.error(`Threshold (k) cannot exceed member capacity (${memberCount})`);
      return;
    }

    try {
      setIsVaultUploading(true);
      setVaultUploadProgress(10);

      // Determine password: if user provided one, use it. If Shamir is enabled and password is blank, generate a secure random hex key.
      let secretKey = uploadPassword.trim();
      if (uploadWithShamir && !secretKey) {
        const randBytes = new Uint8Array(16);
        window.crypto.getRandomValues(randBytes);
        secretKey = Array.from(randBytes)
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
      }

      const shouldEncrypt = Boolean(secretKey);
      let fileToUpload: File | Blob = uploadFile;
      let salt: string | null = null;
      let iv: string | null = null;
      let passwordHash: string | null = null;

      if (shouldEncrypt) {
        setVaultUploadStage("Encrypting file client-side (AES-GCM-256)...");
        const encResult = await encryptFile(uploadFile, secretKey);
        fileToUpload = encResult.encryptedFile;
        salt = encResult.salt;
        iv = encResult.iv;
        passwordHash = await hashPasswordV2(secretKey);
        setVaultUploadProgress(25);
      }

      setVaultUploadStage("Requesting upload URL from server...");
      const expirySeconds = (Number(uploadExpiryHours) || 24) * 3600;
      const metaRes = await requestUploadUrl({
        originalName: uploadFile.name,
        mimeType: shouldEncrypt ? "application/octet-stream" : (uploadFile.type || "application/octet-stream"),
        sizeBytes: fileToUpload.size,
        isEncrypted: shouldEncrypt,
        passwordHash,
        iv,
        salt,
        expirySeconds,
        maxDownloads: 50,
        groupId: uploadTargetGroupId,
        shamirK: uploadWithShamir ? kVal : null,
        shamirN: uploadWithShamir ? (targetGrp?.totalMembersN || memberCount) : null,
      });

      if (!metaRes.data?.presignedUrl || !metaRes.data?.token) {
        throw new Error("Failed to allocate upload session");
      }

      setVaultUploadStage("Uploading encrypted bytes directly to S3...");
      await uploadFileToS3WithProgress(metaRes.data.presignedUrl, fileToUpload, {
        onProgress: (p) => {
          setVaultUploadProgress(25 + Math.round(p * 0.55));
        },
      });

      if (uploadWithShamir) {
        setVaultUploadStage("Splitting secret key into Shamir shards across members...");
        setVaultUploadProgress(85);
        await initializeFileShards(uploadTargetGroupId, (metaRes.data as any).id || metaRes.data.token, {
          password: secretKey,
          thresholdK: kVal,
        });
      }

      setVaultUploadProgress(100);
      toast.success(
        uploadWithShamir
          ? `File "${uploadFile.name}" secured in group vault with ${kVal}-of-${targetGrp?.totalMembersN || memberCount} Shamir shards!`
          : `File "${uploadFile.name}" uploaded to group vault!`,
        { duration: 6000 }
      );

      setUploadModalOpened(false);
      // Refresh current views
      if (selectedGroupDetails && selectedGroupDetails.group.id === uploadTargetGroupId) {
        const refreshedDetails = await fetchGroupDetails(uploadTargetGroupId);
        setSelectedGroupDetails(refreshedDetails);
      }
      loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      toast.error(msg);
    } finally {
      setIsVaultUploading(false);
      setVaultUploadStage("");
      setVaultUploadProgress(0);
    }
  };

  const handleOpenInitShamir = (file?: UserFile) => {
    if (file) {
      setInitFileTarget(file);
      setInitSelectedToken(file.token);
    } else if (profileData?.files && profileData.files.length > 0) {
      setInitFileTarget(profileData.files[0]);
      setInitSelectedToken(profileData.files[0].token);
    } else {
      setInitFileTarget(null);
      setInitSelectedToken("");
    }
    setInitPassword("");
    setInitThreshold(selectedGroupDetails?.group.thresholdK || 2);
    setInitShamirOpened(true);
  };

  const handleSelectTokenForShamir = (tokenVal: string | null) => {
    setInitSelectedToken(tokenVal || "");
    if (!tokenVal) {
      setInitFileTarget(null);
      return;
    }
    const found = (profileData?.files || []).find((f) => f.token === tokenVal)
      || (selectedGroupDetails?.group.files || []).find((f) => f.token === tokenVal);
    if (found) {
      setInitFileTarget(found);
    }
  };

  const handleInitShamirSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroupDetails) return;

    // Resolve target file from initFileTarget, initSelectedToken, or list
    const targetFile = initFileTarget
      || (profileData?.files || []).find((f) => f.token === initSelectedToken)
      || (selectedGroupDetails.group.files || []).find((f) => f.token === initSelectedToken);

    if (!targetFile) {
      toast.error("Please select a file from your uploads using the dropdown");
      return;
    }
    if (!initPassword.trim()) {
      toast.error("Please enter the decryption password for this file");
      return;
    }

    try {
      setIsSubmitting(true);
      // If file not yet attached to this group, automatically share it
      const isAlreadyInGroup = selectedGroupDetails.group.files.some((f) => f.id === targetFile.id);
      if (!isAlreadyInGroup) {
        await shareFileToGroup(selectedGroupDetails.group.id, targetFile.token);
      }

      await initializeFileShards(selectedGroupDetails.group.id, targetFile.id, {
        password: initPassword.trim(),
        thresholdK: Number(initThreshold) || 2,
      });
      toast.success("Shamir Secret Sharing initialized across all group members!");
      setInitShamirOpened(false);
      setInitPassword("");
      // Refresh group details and user profile
      const details = await fetchGroupDetails(selectedGroupDetails.group.id);
      setSelectedGroupDetails(details);
      loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to initialize Shamir secret sharing";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateThresholdSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroupDetails) return;
    try {
      setIsSubmitting(true);
      await updateGroupThreshold(
        selectedGroupDetails.group.id,
        Number(editThresholdK) || 2,
        Number(editTotalN) || selectedGroupDetails.group.groupMembers.length
      );
      toast.success("Group threshold updated!");
      setGroupThresholdOpened(false);
      const details = await fetchGroupDetails(selectedGroupDetails.group.id);
      setSelectedGroupDetails(details);
      loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update threshold";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (authLoading || (!profileData && loading)) {
    return (
      <Container size="md" py={60}>
        <Stack align="center" gap="md">
          <ThemeIcon size={54} radius="xl" color="brand" variant="light">
            <RefreshCw size={26} className="animate-spin" />
          </ThemeIcon>
          <Text c="dimmed" fz="sm">
            Loading your secure dashboard...
          </Text>
        </Stack>
      </Container>
    );
  }

  const stats = profileData?.stats || {
    totalFiles: 0,
    totalBytes: 0,
    totalDownloads: 0,
    groupCount: groups.length,
  };

  return (
    <Container size="md" py="xl">
      <Stack gap="xl">
        {/* Profile Header Banner */}
        <Card
          radius="lg"
          p={{ base: "md", sm: "lg" }}
          withBorder
          style={{
            background: "color-mix(in srgb, var(--mantine-color-body) 95%, transparent)",
            boxShadow: "0 4px 20px rgba(0, 0, 0, 0.04)",
          }}
        >
          <Group justify="space-between" align="center" wrap="wrap" gap="md">
            <Group gap="md">
              <ThemeIcon size={56} radius="xl" color="brand" variant="filled">
                <Users size={28} />
              </ThemeIcon>
              <div>
                <Group gap="xs">
                  <Title order={2} fz={{ base: 20, sm: 24 }} fw={700}>
                    {user?.name || "VaultHub Member"}
                  </Title>
                  <Badge color="brand" variant="light" size="sm">
                    Verified
                  </Badge>
                </Group>
                <Text fz="sm" c="dimmed">
                  {user?.email} • Member since {formatDate(user?.createdAt || "")}
                </Text>
              </div>
            </Group>

            <Group gap="xs">
              <Button
                onClick={() => handleOpenUploadModal()}
                variant="light"
                color="brand"
                size="sm"
                radius="md"
                leftSection={<UploadCloud size={16} />}
              >
                Upload to Vault
              </Button>

              <Button
                variant="subtle"
                color="gray"
                size="sm"
                radius="md"
                onClick={logout}
                leftSection={<LogOut size={16} />}
              >
                Sign Out
              </Button>
            </Group>
          </Group>
        </Card>

        {/* Stats Grid */}
        <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="md">
          <Card withBorder radius="md" p="md">
            <Group justify="space-between" align="flex-start">
              <div>
                <Text fz="xs" c="dimmed" fw={600} tt="uppercase">
                  Groups
                </Text>
                <Title order={3} mt={4} fz={22}>
                  {stats.groupCount}
                </Title>
              </div>
              <ThemeIcon color="brand" variant="light" radius="md" size={36}>
                <Users size={18} />
              </ThemeIcon>
            </Group>
          </Card>

          <Card withBorder radius="md" p="md">
            <Group justify="space-between" align="flex-start">
              <div>
                <Text fz="xs" c="dimmed" fw={600} tt="uppercase">
                  Total Files
                </Text>
                <Title order={3} mt={4} fz={22}>
                  {stats.totalFiles}
                </Title>
              </div>
              <ThemeIcon color="brand" variant="light" radius="md" size={36}>
                <HardDrive size={18} />
              </ThemeIcon>
            </Group>
          </Card>

          <Card withBorder radius="md" p="md">
            <Group justify="space-between" align="flex-start">
              <div>
                <Text fz="xs" c="dimmed" fw={600} tt="uppercase">
                  Total Shared
                </Text>
                <Title order={3} mt={4} fz={22}>
                  {formatBytes(stats.totalBytes)}
                </Title>
              </div>
              <ThemeIcon color="brand" variant="light" radius="md" size={36}>
                <Share2 size={18} />
              </ThemeIcon>
            </Group>
          </Card>

          <Card withBorder radius="md" p="md">
            <Group justify="space-between" align="flex-start">
              <div>
                <Text fz="xs" c="dimmed" fw={600} tt="uppercase">
                  Downloads
                </Text>
                <Title order={3} mt={4} fz={22}>
                  {stats.totalDownloads}
                </Title>
              </div>
              <ThemeIcon color="brand" variant="light" radius="md" size={36}>
                <Download size={18} />
              </ThemeIcon>
            </Group>
          </Card>
        </SimpleGrid>

        {/* Main Content Tabs */}
        <Tabs defaultValue="groups" color="brand">
          <Tabs.List>
            <Tabs.Tab value="groups" leftSection={<Users size={16} />}>
              Group Sharing & Threshold Vaults ({groups.length})
            </Tabs.Tab>
            <Tabs.Tab value="files" leftSection={<HardDrive size={16} />}>
              My Uploaded Files ({profileData?.files.length || 0})
            </Tabs.Tab>
          </Tabs.List>

          {/* TAB 1: GROUPS */}
          <Tabs.Panel value="groups" pt="lg">
            <Stack gap="md">
              <Group justify="space-between" align="center">
                <div>
                  <Title order={3} fz={18}>
                    Your Group Vaults
                  </Title>
                  <Text fz="xs" c="dimmed">
                    Share files with $k$-of-$n$ Shamir's Secret Sharing threshold protection.
                  </Text>
                </div>

                <Group gap="xs">
                  <Button
                    variant="outline"
                    color="brand"
                    size="sm"
                    radius="md"
                    leftSection={<LogIn size={15} />}
                    onClick={() => setJoinGroupOpened(true)}
                  >
                    Join with Code
                  </Button>

                  <Button
                    color="brand"
                    size="sm"
                    radius="md"
                    leftSection={<Plus size={15} />}
                    onClick={() => setCreateGroupOpened(true)}
                  >
                    Create Group Vault
                  </Button>
                </Group>
              </Group>

              {groups.length === 0 ? (
                <Card withBorder radius="lg" p="xl" ta="center">
                  <Stack align="center" gap="sm" py="md">
                    <ThemeIcon size={56} radius="xl" color="brand" variant="light">
                      <Users size={28} />
                    </ThemeIcon>
                    <Title order={4} fz={18}>
                      No Groups Joined Yet
                    </Title>
                    <Text fz="sm" c="dimmed" maw={400}>
                      Create a group vault to share confidential files using Shamir's Secret Sharing where only $k$-of-$n$ members can decrypt.
                    </Text>
                    <Group mt="xs">
                      <Button color="brand" radius="md" onClick={() => setCreateGroupOpened(true)}>
                        Create Group Vault
                      </Button>
                      <Button variant="light" color="brand" radius="md" onClick={() => setJoinGroupOpened(true)}>
                        Join with Code
                      </Button>
                    </Group>
                  </Stack>
                </Card>
              ) : (
                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
                  {groups.map((grp) => (
                    <Card
                      key={grp.id}
                      withBorder
                      radius="md"
                      p="md"
                      style={{
                        cursor: "pointer",
                        transition: "transform 0.15s ease, box-shadow 0.15s ease",
                      }}
                      onClick={() => handleOpenGroupDetails(grp.id)}
                    >
                      <Stack justify="space-between" h="100%">
                        <div>
                          <Group justify="space-between" align="flex-start" mb="xs">
                            <Group gap="xs">
                              <ThemeIcon size={38} radius="md" color="brand" variant="light">
                                <Shield size={20} />
                              </ThemeIcon>
                              <div>
                                <Text fw={700} fz="md" lineClamp={1}>
                                  {grp.name}
                                </Text>
                                <Badge size="xs" color={grp.myRole === "owner" ? "brand" : "gray"}>
                                  {grp.myRole}
                                </Badge>
                              </div>
                            </Group>

                            <Badge variant="dot" color="orange" size="sm">
                              {grp.thresholdK}-of-{grp.totalMembersN} SSS
                            </Badge>
                          </Group>

                          <Text fz="xs" c="dimmed" lineClamp={2} mb="sm">
                            {grp.description || "No description provided."}
                          </Text>
                        </div>

                        <div>
                          <Divider my="xs" />
                          <Group justify="space-between">
                            <Group gap="md">
                              <Text fz="xs" c="dimmed">
                                <strong>{grp.memberCount}</strong> members
                              </Text>
                              <Text fz="xs" c="dimmed">
                                <strong>{grp.fileCount}</strong> files
                              </Text>
                            </Group>
                            <Button
                              variant="subtle"
                              color="brand"
                              size="compact-xs"
                              rightSection={<ArrowUpRight size={14} />}
                            >
                              Open Vault
                            </Button>
                          </Group>
                        </div>
                      </Stack>
                    </Card>
                  ))}
                </SimpleGrid>
              )}
            </Stack>
          </Tabs.Panel>

          {/* TAB 2: MY UPLOADS */}
          <Tabs.Panel value="files" pt="lg">
            <Stack gap="md">
              <Group justify="space-between" align="center">
                <div>
                  <Title order={3} fz={18}>
                    Files Uploaded by You
                  </Title>
                  <Text fz="xs" c="dimmed">
                    Manage your uploaded links, inspect download stats, and revoke files anytime.
                  </Text>
                </div>

                <Button
                  onClick={() => handleOpenUploadModal()}
                  color="brand"
                  size="sm"
                  radius="md"
                  leftSection={<UploadCloud size={16} />}
                >
                  Upload to Vault
                </Button>
              </Group>

              {!profileData?.files.length ? (
                <Card withBorder radius="lg" p="xl" ta="center">
                  <Stack align="center" gap="sm" py="md">
                    <ThemeIcon size={56} radius="xl" color="brand" variant="light">
                      <HardDrive size={28} />
                    </ThemeIcon>
                    <Title order={4} fz={18}>
                      No Files Uploaded
                    </Title>
                    <Text fz="sm" c="dimmed" maw={400}>
                      Any files you upload while signed in will automatically appear here with full download analytics.
                    </Text>
                    <Button onClick={() => handleOpenUploadModal()} color="brand" radius="md" mt="xs" leftSection={<UploadCloud size={16} />}>
                      Upload Your First File
                    </Button>
                  </Stack>
                </Card>
              ) : (
                <Card withBorder radius="md" p={0} style={{ overflowX: "auto" }}>
                  <Table highlightOnHover verticalSpacing="sm" horizontalSpacing="md">
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>File Name</Table.Th>
                        <Table.Th>Size</Table.Th>
                        <Table.Th>Security</Table.Th>
                        <Table.Th>Downloads</Table.Th>
                        <Table.Th>Shared In</Table.Th>
                        <Table.Th>Actions</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {profileData.files.map((f) => (
                        <Table.Tr key={f.id}>
                          <Table.Td>
                            <Group gap="xs" wrap="nowrap">
                              <ThemeIcon size={30} radius="md" color="brand" variant="light">
                                <FileText size={16} />
                              </ThemeIcon>
                              <div>
                                <Text fz="sm" fw={600} lineClamp={1}>
                                  {f.originalName}
                                </Text>
                                <Text fz="xs" c="dimmed">
                                  {formatDate(f.createdAt)}
                                </Text>
                              </div>
                            </Group>
                          </Table.Td>

                          <Table.Td>
                            <Text fz="sm">{formatBytes(f.sizeBytes)}</Text>
                          </Table.Td>

                          <Table.Td>
                            {f.shamirK ? (
                              <Badge color="orange" variant="filled" size="sm" leftSection={<Shield size={10} />}>
                                {f.shamirK}-of-{f.shamirN || "N"} SSS
                              </Badge>
                            ) : f.isEncrypted ? (
                              <Badge color="green" variant="light" size="sm" leftSection={<Shield size={10} />}>
                                Encrypted
                              </Badge>
                            ) : (
                              <Badge color="gray" variant="light" size="sm">
                                Standard
                              </Badge>
                            )}
                          </Table.Td>

                          <Table.Td>
                            <Text fz="sm">
                              {f.downloadCount} / {f.maxDownloads || "∞"}
                            </Text>
                          </Table.Td>

                          <Table.Td>
                            {f.group ? (
                              <Badge color="violet" variant="light" size="sm">
                                {f.group.name}
                              </Badge>
                            ) : (
                              <Text fz="xs" c="dimmed">
                                Direct Link
                              </Text>
                            )}
                          </Table.Td>

                          <Table.Td>
                            <Group gap="xs">
                              <CopyButton value={f.shareUrl}>
                                {({ copied, copy }) => (
                                  <Tooltip label={copied ? "Link Copied!" : "Copy Share Link"}>
                                    <ActionIcon
                                      variant="light"
                                      color={copied ? "teal" : "brand"}
                                      size="sm"
                                      radius="md"
                                      onClick={copy}
                                    >
                                      {copied ? <Check size={14} /> : <Share2 size={14} />}
                                    </ActionIcon>
                                  </Tooltip>
                                )}
                              </CopyButton>

                              <Tooltip label="Open Link">
                                <ActionIcon
                                  component="a"
                                  href={f.shareUrl}
                                  target="_blank"
                                  variant="light"
                                  color="blue"
                                  size="sm"
                                  radius="md"
                                >
                                  <ExternalLink size={14} />
                                </ActionIcon>
                              </Tooltip>

                              <Tooltip label="Delete File">
                                <ActionIcon
                                  variant="light"
                                  color="red"
                                  size="sm"
                                  radius="md"
                                  onClick={() => handleDeleteFile(f.token, f.originalName)}
                                >
                                  <Trash2 size={14} />
                                </ActionIcon>
                              </Tooltip>
                            </Group>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Card>
              )}
            </Stack>
          </Tabs.Panel>
        </Tabs>

        {/* MODAL: CREATE GROUP */}
        <Modal
          opened={createGroupOpened}
          onClose={() => setCreateGroupOpened(false)}
          title="Create New Group Vault"
          radius="md"
        >
          <form onSubmit={handleCreateGroup}>
            <Stack gap="sm">
              <TextInput
                required
                label="Group Name"
                placeholder="e.g. Finance Vault, Engineering Alpha"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                radius="md"
              />

              <Textarea
                label="Description"
                placeholder="What is this group used for?"
                value={newGroupDesc}
                onChange={(e) => setNewGroupDesc(e.target.value)}
                radius="md"
                rows={3}
              />

              <Group grow>
                <NumberInput
                  label="Threshold (k)"
                  description="Member shares needed to decrypt"
                  value={newGroupThreshold}
                  onChange={setNewGroupThreshold}
                  min={2}
                  max={20}
                  radius="md"
                />
                <NumberInput
                  label="Initial Members (n)"
                  description="Initial member capacity"
                  value={newGroupTotal}
                  onChange={setNewGroupTotal}
                  min={2}
                  max={50}
                  radius="md"
                />
              </Group>

              <Button type="submit" color="brand" radius="md" loading={isSubmitting} mt="xs">
                Create Group Vault
              </Button>
            </Stack>
          </form>
        </Modal>

        {/* MODAL: JOIN GROUP */}
        <Modal
          opened={joinGroupOpened}
          onClose={() => setJoinGroupOpened(false)}
          title="Join a Group Vault"
          radius="md"
        >
          <form onSubmit={handleJoinGroup}>
            <Stack gap="sm">
              <TextInput
                required
                label="Group Invite Code"
                placeholder="e.g. VH-5C711A"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                radius="md"
                description="Ask the group owner for their 6-character invite code."
              />

              <Button type="submit" color="brand" radius="md" loading={isSubmitting} mt="xs">
                Join Group Vault
              </Button>
            </Stack>
          </form>
        </Modal>

        {/* MODAL: GROUP DETAILS */}
        <Modal
          opened={groupDetailsOpened}
          onClose={() => {
            setGroupDetailsOpened(false);
            setSelectedGroupDetails(null);
          }}
          title={selectedGroupDetails?.group.name || "Group Details"}
          size="lg"
          radius="md"
        >
          {loadingGroupDetails ? (
            <Stack align="center" py="xl">
              <ThemeIcon size={44} radius="xl" color="brand" variant="light">
                <RefreshCw size={22} className="animate-spin" />
              </ThemeIcon>
              <Text fz="sm" c="dimmed">
                Loading group vault...
              </Text>
            </Stack>
          ) : selectedGroupDetails ? (
            <Stack gap="md">
              {/* Group Overview Banner */}
              <Card withBorder radius="md" p="sm" bg="rgba(239, 100, 48, 0.06)">
                <Group justify="space-between" align="center" wrap="wrap" gap="sm">
                  <div>
                    <Text fz="xs" c="dimmed" tt="uppercase" fw={600}>
                      Group Invite Code
                    </Text>
                    <Group gap="xs">
                      <Text fz="lg" fw={700} className="font-mono" style={{ color: "#EF6430" }}>
                        {selectedGroupDetails.group.code}
                      </Text>
                      <CopyButton value={selectedGroupDetails.group.code || ""}>
                        {({ copied, copy }) => (
                          <Tooltip label={copied ? "Copied!" : "Copy Code"}>
                            <ActionIcon variant="light" color={copied ? "teal" : "brand"} size="sm" onClick={copy}>
                              {copied ? <Check size={14} /> : <Copy size={14} />}
                            </ActionIcon>
                          </Tooltip>
                        )}
                      </CopyButton>
                    </Group>
                  </div>

                  <Group gap="xs">
                    <Tooltip label="Shamir's Secret Sharing threshold">
                      <Badge color="orange" variant="filled" size="md" leftSection={<Shield size={12} />}>
                        Threshold: {selectedGroupDetails.group.thresholdK} of {selectedGroupDetails.group.totalMembersN}
                      </Badge>
                    </Tooltip>

                    {selectedGroupDetails.myRole === "owner" && (
                      <ActionIcon
                        variant="light"
                        color="orange"
                        size="sm"
                        title="Edit threshold settings"
                        onClick={() => setGroupThresholdOpened(true)}
                      >
                        <Sliders size={14} />
                      </ActionIcon>
                    )}

                    <Badge color="brand" variant="light">
                      Role: {selectedGroupDetails.myRole}
                    </Badge>
                    <Button
                      variant="subtle"
                      color="red"
                      size="xs"
                      onClick={() => handleLeaveGroup(selectedGroupDetails.group.id)}
                    >
                      {selectedGroupDetails.myRole === "owner" ? "Delete Group" : "Leave"}
                    </Button>
                  </Group>
                </Group>
                {selectedGroupDetails.group.description && (
                  <Text fz="xs" mt="xs" c="dimmed">
                    {selectedGroupDetails.group.description}
                  </Text>
                )}
              </Card>

              {/* Members Section */}
              <div>
                <Title order={5} fz={15} mb="xs">
                  Vault Members ({selectedGroupDetails.group.groupMembers.length})
                </Title>
                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
                  {selectedGroupDetails.group.groupMembers.map((m) => (
                    <Card key={m.id} withBorder radius="sm" p="xs">
                      <Group justify="space-between" align="center">
                        <Group gap="xs">
                          <ThemeIcon size={28} radius="xl" color="brand" variant="light">
                            <UserCheck size={14} />
                          </ThemeIcon>
                          <div>
                            <Text fz="xs" fw={600}>
                              {m.user.name || m.user.email.split("@")[0]}
                            </Text>
                            <Text fz={10} c="dimmed">
                              {m.user.email}
                            </Text>
                          </div>
                        </Group>
                        <Badge size="xs" variant="outline" color={m.role === "owner" ? "brand" : "gray"}>
                          {m.role}
                        </Badge>
                      </Group>
                    </Card>
                  ))}
                </SimpleGrid>
              </div>

              <Divider />

              {/* Group Files Section */}
              <div>
                <Group justify="space-between" align="center" mb="xs">
                  <Title order={5} fz={15}>
                    Files Shared in Group ({selectedGroupDetails.group.files.length})
                  </Title>
                  <Group gap="xs">
                    <Button
                      size="xs"
                      color="brand"
                      variant="filled"
                      leftSection={<UploadCloud size={13} />}
                      onClick={() => handleOpenUploadModal(selectedGroupDetails.group.id)}
                    >
                      Upload to Group Vault
                    </Button>
                    <Button
                      size="xs"
                      color="orange"
                      variant="light"
                      leftSection={<Layers size={13} />}
                      onClick={() => handleOpenInitShamir()}
                    >
                      Configure Shamir's
                    </Button>
                  </Group>
                </Group>

                {/* Quick add file to this group */}
                <Group gap="xs" mb="sm" wrap="wrap">
                  <Select
                    placeholder="Select from your uploads..."
                    data={(profileData?.files || []).map((f) => ({
                      value: f.token,
                      label: `${f.originalName} (${f.token.slice(0, 8)}...) - ${formatBytes(f.sizeBytes)}`,
                    }))}
                    value={shareFileToken}
                    onChange={(val) => setShareFileToken(val || "")}
                    searchable
                    clearable
                    size="xs"
                    radius="md"
                    style={{ minWidth: 230, flex: 1 }}
                    nothingFoundMessage="No uploaded files found"
                  />
                  <TextInput
                    placeholder="Or paste file link / token (e.g. http://localhost:5173/file/...)"
                    value={shareFileToken}
                    onChange={(e) => setShareFileToken(e.target.value)}
                    size="xs"
                    radius="md"
                    style={{ minWidth: 260, flex: 1 }}
                  />
                  <Button
                    size="xs"
                    color="brand"
                    radius="md"
                    onClick={() => handleShareFileToGroup(selectedGroupDetails.group.id)}
                  >
                    Share to Group
                  </Button>
                </Group>

                {selectedGroupDetails.group.files.length === 0 ? (
                  <Stack align="center" py="md" gap="xs">
                    <Text fz="xs" c="dimmed" ta="center">
                      No files shared in this group yet. Upload directly to this vault or attach an existing file above!
                    </Text>
                    <Button
                      size="xs"
                      color="brand"
                      variant="light"
                      leftSection={<UploadCloud size={13} />}
                      onClick={() => handleOpenUploadModal(selectedGroupDetails.group.id)}
                    >
                      Upload First File to Group
                    </Button>
                  </Stack>
                ) : (
                  <Stack gap="xs">
                    {selectedGroupDetails.group.files.map((file) => (
                      <Card key={file.id} withBorder radius="sm" p="xs">
                        <Group justify="space-between" align="center" wrap="wrap" gap="xs">
                          <Group gap="xs" style={{ flex: 1, minWidth: 200 }}>
                            <ThemeIcon size={32} radius="md" color="brand" variant="light">
                              <FileText size={16} />
                            </ThemeIcon>
                            <div>
                              <Text fz="xs" fw={600} lineClamp={1}>
                                {file.originalName}
                              </Text>
                              <Group gap={6}>
                                <Text fz={10} c="dimmed">
                                  {formatBytes(file.sizeBytes)} • by {file.user?.name || "Member"}
                                </Text>
                                {file.shamirK ? (
                                  <Badge color="orange" size="xs" variant="filled">
                                    🔒 {file.shamirK}-of-{file.shamirN || selectedGroupDetails.group.groupMembers.length} SSS
                                  </Badge>
                                ) : (
                                  <Badge color="gray" size="xs" variant="light">
                                    Standard Encrypted
                                  </Badge>
                                )}
                              </Group>
                            </div>
                          </Group>

                          <Group gap="xs">
                            {/* Shamir Decrypt Button */}
                            <Button
                              size="xs"
                              color="orange"
                              variant="filled"
                              style={{ backgroundColor: "#EF6430" }}
                              leftSection={<Unlock size={13} />}
                              onClick={() => handleOpenShamirModal(file)}
                            >
                              Shamir Decrypt
                            </Button>

                            {/* If Shamir not configured yet, allow setting it up */}
                            {!file.shamirK && (
                              <Button
                                size="xs"
                                variant="light"
                                color="orange"
                                leftSection={<Layers size={13} />}
                                onClick={() => handleOpenInitShamir(file)}
                              >
                                Setup SSS
                              </Button>
                            )}

                            <CopyButton value={`${window.location.origin}/file/${file.token}`}>
                              {({ copied, copy }) => (
                                <Tooltip label={copied ? "Copied!" : "Copy Link"}>
                                  <ActionIcon
                                    size="sm"
                                    variant="light"
                                    color={copied ? "teal" : "brand"}
                                    onClick={copy}
                                  >
                                    {copied ? <Check size={14} /> : <Share2 size={14} />}
                                  </ActionIcon>
                                </Tooltip>
                              )}
                            </CopyButton>

                            <ActionIcon
                              component="a"
                              href={`/file/${file.token}`}
                              target="_blank"
                              size="sm"
                              variant="light"
                              color="blue"
                            >
                              <ExternalLink size={14} />
                            </ActionIcon>
                          </Group>
                        </Group>
                      </Card>
                    ))}
                  </Stack>
                )}
              </div>
            </Stack>
          ) : null}
        </Modal>

        {/* MODAL: SHAMIR DECRYPTION & SHARDS */}
        <Modal
          opened={shamirModalOpened}
          onClose={() => {
            setShamirModalOpened(false);
            setSelectedFileForShamir(null);
            setShardsData(null);
          }}
          title={
            <Group gap="xs">
              <ThemeIcon color="orange" variant="light" radius="md">
                <Shield size={18} />
              </ThemeIcon>
              <div>
                <Text fw={700} fz="sm">Shamir's Secret Sharing Decryption</Text>
                <Text fz="xs" c="dimmed">{selectedFileForShamir?.originalName}</Text>
              </div>
            </Group>
          }
          size="lg"
          radius="md"
        >
          {loadingShards ? (
            <Stack align="center" py="xl">
              <RefreshCw size={24} className="animate-spin text-orange-500" />
              <Text fz="xs" c="dimmed">Loading cryptographic shards...</Text>
            </Stack>
          ) : shardsData ? (
            <Stack gap="md">
              {/* Threshold status banner */}
              <Card withBorder radius="md" p="sm" bg="rgba(239, 100, 48, 0.06)">
                <Group justify="space-between" align="center" mb={6}>
                  <Text fz="xs" fw={700} tt="uppercase" c="dimmed">
                    Reconstruction Threshold
                  </Text>
                  <Badge color={shardsData.availableSharesCount + manualSharesList.length >= shardsData.thresholdK ? "green" : "orange"} size="md">
                    {shardsData.availableSharesCount + manualSharesList.length} of {shardsData.thresholdK} Shares Ready
                  </Badge>
                </Group>
                <Progress
                  value={Math.min(100, ((shardsData.availableSharesCount + manualSharesList.length) / shardsData.thresholdK) * 100)}
                  color="#EF6430"
                  size="sm"
                  radius="xl"
                  animated={shardsData.availableSharesCount + manualSharesList.length < shardsData.thresholdK}
                />
                <Text fz="xs" c="dimmed" mt={6}>
                  {shardsData.availableSharesCount + manualSharesList.length >= shardsData.thresholdK ? (
                    <strong style={{ color: "#2b8a3e" }}>✓ Threshold reached! Any authorized member can decrypt this file now.</strong>
                  ) : (
                    <span>
                      Need at least <strong>{shardsData.thresholdK - (shardsData.availableSharesCount + manualSharesList.length)}</strong> more member share(s) to decrypt.
                    </span>
                  )}
                </Text>
              </Card>

              {/* YOUR PERSONAL SHARD */}
              <Card withBorder radius="md" p="sm">
                <Group justify="space-between" align="center" mb="xs">
                  <Group gap="xs">
                    <Key size={16} color="#EF6430" />
                    <Text fz="sm" fw={600}>Your Member Shard</Text>
                  </Group>
                  {shardsData.myShard ? (
                    <Badge color={shardsData.myShard.isContributed ? "teal" : "gray"} variant="light" size="xs">
                      {shardsData.myShard.isContributed ? "Contributed to Pool" : "Held Privately"}
                    </Badge>
                  ) : (
                    <Badge color="red" size="xs">No Shard Assigned</Badge>
                  )}
                </Group>

                {shardsData.myShard ? (
                  <Stack gap="xs">
                    <Group justify="space-between" align="center">
                      <Text fz="xs" c="dimmed">
                        Share Index: <strong>x = {shardsData.myShard.shareX}</strong>
                      </Text>
                      <Group gap={6}>
                        <ActionIcon
                          size="xs"
                          variant="subtle"
                          color="gray"
                          onClick={() => setShowMyShardKey(!showMyShardKey)}
                          title={showMyShardKey ? "Hide key" : "Show key"}
                        >
                          {showMyShardKey ? <EyeOff size={14} /> : <Eye size={14} />}
                        </ActionIcon>
                        <CopyButton value={shardsData.myShard.formatted}>
                          {({ copied, copy }) => (
                            <Button size="compact-xs" variant="light" color={copied ? "teal" : "brand"} onClick={copy} leftSection={<Copy size={11} />}>
                              {copied ? "Copied" : "Copy Token"}
                            </Button>
                          )}
                        </CopyButton>
                      </Group>
                    </Group>

                    {showMyShardKey && (
                      <Paper p="xs" bg="var(--mantine-color-default-border)" radius="sm">
                        <Text fz={10} className="font-mono" style={{ wordBreak: "break-all" }}>
                          {shardsData.myShard.formatted}
                        </Text>
                      </Paper>
                    )}

                    <Group justify="space-between" mt={4}>
                      <Text fz="xs" c="dimmed">
                        Contribute your shard to the group pool so other members can decrypt without manual texting:
                      </Text>
                      <Button
                        size="xs"
                        variant={shardsData.myShard.isContributed ? "light" : "filled"}
                        color={shardsData.myShard.isContributed ? "gray" : "orange"}
                        onClick={handleToggleContribute}
                      >
                        {shardsData.myShard.isContributed ? "Withdraw from Pool" : "Contribute to Pool"}
                      </Button>
                    </Group>
                  </Stack>
                ) : (
                  <Text fz="xs" c="dimmed">
                    You were not in the group when this file was protected, or no shard was generated for your account.
                  </Text>
                )}
              </Card>

              {/* GROUP SHARD POOL STATUS */}
              <Card withBorder radius="md" p="sm">
                <Text fz="sm" fw={600} mb="xs">
                  Group Member Shares ({shardsData.shards.length})
                </Text>
                <Stack gap={6}>
                  {shardsData.shards.map((s) => (
                    <Group key={s.id} justify="space-between" align="center" wrap="nowrap">
                      <Group gap="xs">
                        <UserCheck size={14} color="#EF6430" />
                        <div>
                          <Text fz="xs" fw={500}>
                            {s.userName} {s.userId === user?.id && <span style={{ color: "#EF6430" }}>(You)</span>}
                          </Text>
                          <Text fz={10} c="dimmed">Share x={s.shareX}</Text>
                        </div>
                      </Group>
                      <Badge
                        size="xs"
                        variant={s.isContributed ? "filled" : "outline"}
                        color={s.isContributed ? "teal" : "gray"}
                      >
                        {s.isContributed ? "✓ In Pool" : "Private"}
                      </Badge>
                    </Group>
                  ))}
                </Stack>
              </Card>

              {/* MANUAL SHARE INPUT */}
              <Card withBorder radius="md" p="sm">
                <Text fz="sm" fw={600} mb={4}>
                  Paste Colleague's Shard Token (Offline / Direct Share)
                </Text>
                <Text fz="xs" c="dimmed" mb="xs">
                  If another member gave you their share token directly (e.g. <code>VH-SSS:...</code>), paste it here:
                </Text>
                <Group gap="xs">
                  <TextInput
                    size="xs"
                    placeholder="VH-SSS:xxxx:2:abcdef..."
                    value={pasteShareInput}
                    onChange={(e) => setPasteShareInput(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <Button size="xs" color="orange" variant="light" onClick={handleAddManualShare}>
                    Add Share
                  </Button>
                </Group>

                {manualSharesList.length > 0 && (
                  <Stack gap={4} mt="xs">
                    {manualSharesList.map((str, idx) => (
                      <Group key={idx} justify="space-between" p={4} bg="rgba(0,0,0,0.03)" style={{ borderRadius: 4 }}>
                        <Text fz={10} className="font-mono" lineClamp={1} style={{ flex: 1 }}>
                          {str}
                        </Text>
                        <ActionIcon size="xs" color="red" variant="subtle" onClick={() => handleRemoveManualShare(idx)}>
                          <Trash2 size={12} />
                        </ActionIcon>
                      </Group>
                    ))}
                  </Stack>
                )}
              </Card>

              {/* RECONSTRUCTION & DECRYPTION ACTION */}
              {reconstructedPassword && (
                <Card withBorder radius="md" p="xs" bg="rgba(43, 138, 62, 0.08)">
                  <Group justify="space-between" align="center">
                    <Text fz="xs" fw={600} c="green">
                      ✓ Key Reconstructed: <code className="font-mono">{reconstructedPassword}</code>
                    </Text>
                    <CopyButton value={reconstructedPassword}>
                      {({ copied, copy }) => (
                        <Button size="compact-xs" color="teal" variant="light" onClick={copy}>
                          {copied ? "Copied" : "Copy Password"}
                        </Button>
                      )}
                    </CopyButton>
                  </Group>
                </Card>
              )}

              <Button
                fullWidth
                size="md"
                color="orange"
                style={{ backgroundColor: "#EF6430" }}
                leftSection={<Unlock size={18} />}
                disabled={shardsData.availableSharesCount + manualSharesList.length < shardsData.thresholdK || isDecrypting}
                loading={isDecrypting}
                onClick={handleReconstructAndDecrypt}
              >
                Reconstruct Key & Decrypt File ({shardsData.availableSharesCount + manualSharesList.length}/{shardsData.thresholdK} Shares)
              </Button>
            </Stack>
          ) : (
            <Text fz="sm" c="dimmed">No shard data available.</Text>
          )}
        </Modal>

        {/* MODAL: INITIALIZE SHAMIR PROTECTION ON FILE */}
        <Modal
          opened={initShamirOpened}
          onClose={() => setInitShamirOpened(false)}
          title="Configure Shamir's Secret Sharing (k-of-n)"
          radius="md"
        >
          <form onSubmit={handleInitShamirSubmit}>
            <Stack gap="sm">
              <Text fz="xs" c="dimmed">
                Splits the decryption password into cryptographic shares across all <strong>{selectedGroupDetails?.group.groupMembers.length}</strong> group members. Only when <strong>k</strong> members pool their shares can the file be unlocked.
              </Text>

              <Select
                required
                label="Select File Token (from your uploaded files)"
                description="Choose the uploaded file to configure with Shamir's Secret Sharing"
                placeholder={(profileData?.files?.length || 0) > 0 ? "Select an uploaded file..." : "No uploaded files found"}
                data={[
                  ...(profileData?.files || []).map((f) => ({
                    value: f.token,
                    label: `${f.originalName} (${f.token.slice(0, 8)}...) • ${formatBytes(f.sizeBytes)}${f.shamirK ? ` [${f.shamirK}-of-${f.shamirN} SSS]` : ""}`,
                  })),
                  ...(selectedGroupDetails?.group.files || [])
                    .filter((gf) => !(profileData?.files || []).some((pf) => pf.token === gf.token))
                    .map((f) => ({
                      value: f.token,
                      label: `${f.originalName} (${f.token.slice(0, 8)}...) • ${formatBytes(f.sizeBytes)}${f.shamirK ? ` [${f.shamirK}-of-${f.shamirN} SSS]` : ""}`,
                    })),
                ]}
                value={initSelectedToken}
                onChange={handleSelectTokenForShamir}
                searchable
                radius="md"
                nothingFoundMessage="No uploaded files found"
              />

              <PasswordInput
                required
                label="File Encryption Password"
                placeholder="Enter password used to encrypt this file"
                value={initPassword}
                onChange={(e) => setInitPassword(e.target.value)}
                radius="md"
              />

              <NumberInput
                required
                label="Threshold (k)"
                description="Minimum shares required to reconstruct and decrypt"
                value={initThreshold}
                onChange={setInitThreshold}
                min={2}
                max={selectedGroupDetails?.group.groupMembers.length || 2}
                radius="md"
              />

              <Button type="submit" color="orange" style={{ backgroundColor: "#EF6430" }} radius="md" loading={isSubmitting} mt="xs">
                Split Secret & Assign Shards
              </Button>
            </Stack>
          </form>
        </Modal>

        {/* MODAL: EDIT GROUP THRESHOLD */}
        <Modal
          opened={groupThresholdOpened}
          onClose={() => setGroupThresholdOpened(false)}
          title="Update Group SSS Threshold"
          radius="md"
        >
          <form onSubmit={handleUpdateThresholdSubmit}>
            <Stack gap="sm">
              <Text fz="xs" c="dimmed">
                Adjust default $k$-of-$n$ threshold settings for this vault.
              </Text>

              <Group grow>
                <NumberInput
                  required
                  label="Threshold (k)"
                  value={editThresholdK}
                  onChange={setEditThresholdK}
                  min={2}
                  max={selectedGroupDetails?.group.groupMembers.length || 2}
                  radius="md"
                />
                <NumberInput
                  required
                  label="Total Members (n)"
                  value={editTotalN}
                  onChange={setEditTotalN}
                  min={2}
                  max={50}
                  radius="md"
                />
              </Group>

              <Button type="submit" color="brand" radius="md" loading={isSubmitting} mt="xs">
                Save Threshold Settings
              </Button>
            </Stack>
          </form>
        </Modal>

        {/* MODAL: DIRECT GROUP VAULT UPLOAD */}
        <Modal
          opened={uploadModalOpened}
          onClose={() => {
            if (!isVaultUploading) setUploadModalOpened(false);
          }}
          title={
            <Group gap="xs">
              <ThemeIcon color="brand" variant="light" radius="md">
                <UploadCloud size={18} />
              </ThemeIcon>
              <Text fw={700}>Upload to Group Vault</Text>
            </Group>
          }
          size="md"
          radius="md"
        >
          <form onSubmit={handlePerformVaultUpload}>
            <Stack gap="sm">
              <Text fz="xs" c="dimmed">
                Upload confidential files directly into your group vault with optional client-side AES-GCM encryption and Shamir's Secret Sharing ($k$-of-$n$).
              </Text>

              <Select
                required
                label="Target Group Vault"
                description="Select which group vault this file belongs to"
                placeholder={groups.length > 0 ? "Select group vault..." : "No groups available"}
                data={groups.map((g) => ({
                  value: g.id,
                  label: `${g.name} (${g.memberCount} members • ${g.thresholdK}-of-${g.totalMembersN} SSS)`,
                }))}
                value={uploadTargetGroupId}
                onChange={(val) => {
                  setUploadTargetGroupId(val || "");
                  const grp = groups.find((g) => g.id === val);
                  if (grp) setUploadThresholdK(grp.thresholdK || 2);
                }}
                radius="md"
              />

              <FileInput
                required
                label="Select File"
                placeholder="Click to choose a file"
                value={uploadFile}
                onChange={setUploadFile}
                radius="md"
                leftSection={<FileText size={16} />}
              />

              {uploadFile && (
                <Text fz="xs" c="dimmed">
                  Selected: <strong>{uploadFile.name}</strong> ({formatBytes(uploadFile.size)})
                </Text>
              )}

              <Select
                label="Expiration Time"
                value={uploadExpiryHours}
                onChange={(val) => setUploadExpiryHours(val || "24")}
                data={[
                  { value: "1", label: "1 hour" },
                  { value: "6", label: "6 hours" },
                  { value: "24", label: "24 hours (1 day)" },
                  { value: "72", label: "3 days" },
                  { value: "168", label: "7 days" },
                  { value: "720", label: "30 days" },
                ]}
                radius="md"
              />

              <Divider my="xs" />

              <Switch
                label="Enable Shamir's Secret Sharing (k-of-n)"
                description="Splits file key into mathematical shards across members. Only k members can reconstruct it."
                checked={uploadWithShamir}
                onChange={(e) => setUploadWithShamir(e.currentTarget.checked)}
                color="orange"
              />

              {uploadWithShamir && (
                <Stack gap="xs" p="xs" style={{ background: "rgba(239, 100, 48, 0.05)", borderRadius: 8 }}>
                  <NumberInput
                    required
                    label="Shamir Threshold (k)"
                    description="Minimum members required to reconstruct the file key"
                    value={uploadThresholdK}
                    onChange={setUploadThresholdK}
                    min={2}
                    max={
                      groups.find((g) => g.id === uploadTargetGroupId)?.memberCount ||
                      groups.find((g) => g.id === uploadTargetGroupId)?.totalMembersN ||
                      10
                    }
                    radius="md"
                  />
                  <PasswordInput
                    label="Secret File Key / Password (optional)"
                    description="Leave empty to automatically generate a cryptographic 256-bit secret key"
                    placeholder="Auto-generated if left blank"
                    value={uploadPassword}
                    onChange={(e) => setUploadPassword(e.target.value)}
                    radius="md"
                  />
                </Stack>
              )}

              {!uploadWithShamir && (
                <PasswordInput
                  label="Password Protection (optional)"
                  description="Standard AES-GCM client-side encryption. Leave blank for unencrypted storage."
                  placeholder="Optional file password"
                  value={uploadPassword}
                  onChange={(e) => setUploadPassword(e.target.value)}
                  radius="md"
                />
              )}

              {isVaultUploading && (
                <Stack gap="xs" mt="xs">
                  <Progress value={vaultUploadProgress} color="brand" striped animated />
                  <Text fz="xs" c="dimmed" ta="center">
                    {vaultUploadStage || `${vaultUploadProgress}% uploaded...`}
                  </Text>
                </Stack>
              )}

              <Button
                type="submit"
                color="brand"
                radius="md"
                loading={isVaultUploading}
                disabled={!uploadFile || !uploadTargetGroupId}
                mt="xs"
                leftSection={<UploadCloud size={16} />}
              >
                {uploadWithShamir ? "Encrypt, Shard & Upload to Vault" : "Upload to Group Vault"}
              </Button>
            </Stack>
          </form>
        </Modal>
      </Stack>
    </Container>
  );
}
