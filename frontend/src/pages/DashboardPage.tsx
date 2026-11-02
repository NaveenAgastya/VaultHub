import React, { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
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
  Box,
  Divider,
  CopyButton,
  NumberInput,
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
} from "../lib/authApi";
import type {
  UserProfileData,
  GroupItem,
  GroupDetailsData,
} from "../lib/authApi";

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

  // Check auth
  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/auth", { replace: true });
    }
  }, [user, authLoading, navigate]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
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

    setIsSubmitting(true);
    try {
      const created = await createGroup({
        name: newGroupName.trim(),
        description: newGroupDesc.trim() || undefined,
        thresholdK: Number(newGroupThreshold) || 2,
        totalMembersN: Number(newGroupTotal) || 3,
      });
      toast.success(`Group "${created.name}" created!`);
      setNewGroupName("");
      setNewGroupDesc("");
      setCreateGroupOpened(false);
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
      toast.error("Please enter a group invite code");
      return;
    }

    setIsSubmitting(true);
    try {
      const joined = await joinGroup(joinCode.trim());
      toast.success(`Joined "${joined.name}"!`);
      setJoinCode("");
      setJoinGroupOpened(false);
      loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to join group";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenGroupDetails = async (groupId: string) => {
    setGroupDetailsOpened(true);
    setLoadingGroupDetails(true);
    try {
      const details = await fetchGroupDetails(groupId);
      setSelectedGroupDetails(details);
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
      await shareFileToGroup(groupId, shareFileToken);
      toast.success("File added to group!");
      setShareFileToken("");
      // Refresh details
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
                component={Link}
                to="/"
                variant="light"
                color="brand"
                size="sm"
                radius="md"
                leftSection={<Plus size={16} />}
              >
                Upload File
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
                  Files Shared
                </Text>
                <Title order={3} mt={4} fz={22}>
                  {stats.totalFiles}
                </Title>
              </div>
              <ThemeIcon color="blue" variant="light" radius="md" size={36}>
                <FileText size={18} />
              </ThemeIcon>
            </Group>
          </Card>

          <Card withBorder radius="md" p="md">
            <Group justify="space-between" align="flex-start">
              <div>
                <Text fz="xs" c="dimmed" fw={600} tt="uppercase">
                  Storage Used
                </Text>
                <Title order={3} mt={4} fz={22}>
                  {formatBytes(stats.totalBytes)}
                </Title>
              </div>
              <ThemeIcon color="green" variant="light" radius="md" size={36}>
                <HardDrive size={18} />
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
              <ThemeIcon color="violet" variant="light" radius="md" size={36}>
                <Download size={18} />
              </ThemeIcon>
            </Group>
          </Card>
        </SimpleGrid>

        {/* Dashboard Tabs */}
        <Tabs defaultValue="groups" color="brand" radius="md">
          <Tabs.List>
            <Tabs.Tab value="groups" leftSection={<Users size={16} />}>
              Group Sharing ({groups.length})
            </Tabs.Tab>
            <Tabs.Tab value="files" leftSection={<HardDrive size={16} />}>
              My Vault Files ({profileData?.files.length || 0})
            </Tabs.Tab>
          </Tabs.List>

          {/* TAB 1: GROUP SHARING */}
          <Tabs.Panel value="groups" pt="lg">
            <Stack gap="md">
              <Group justify="space-between" align="center" wrap="wrap">
                <div>
                  <Title order={3} fz={18}>
                    Your Shared Vaults & Groups
                  </Title>
                  <Text fz="xs" c="dimmed">
                    Create secure groups, share invite codes, and exchange end-to-end encrypted files.
                  </Text>
                </div>

                <Group gap="xs">
                  <Button
                    variant="default"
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
                    Create Group
                  </Button>
                </Group>
              </Group>

              {groups.length === 0 ? (
                <Card withBorder radius="lg" p="xl" ta="center">
                  <Stack align="center" gap="sm" py="md">
                    <ThemeIcon size={60} radius="xl" color="brand" variant="light">
                      <Users size={32} />
                    </ThemeIcon>
                    <Title order={4} fz={18}>
                      No Groups Yet
                    </Title>
                    <Text fz="sm" c="dimmed" maw={440}>
                      Create a group to share encrypted documents with your teammates, or join an existing
                      vault using an invite code.
                    </Text>
                    <Group gap="sm" mt="xs">
                      <Button
                        color="brand"
                        radius="md"
                        leftSection={<Plus size={16} />}
                        onClick={() => setCreateGroupOpened(true)}
                      >
                        Create Your First Group
                      </Button>
                      <Button
                        variant="default"
                        radius="md"
                        leftSection={<LogIn size={16} />}
                        onClick={() => setJoinGroupOpened(true)}
                      >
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
                      p="lg"
                      style={{
                        cursor: "pointer",
                        transition: "transform 0.15s ease, box-shadow 0.15s ease",
                      }}
                      className="hover:-translate-y-0.5 hover:shadow-md"
                      onClick={() => handleOpenGroupDetails(grp.id)}
                    >
                      <Stack justify="space-between" h="100%" gap="md">
                        <div>
                          <Group justify="space-between" align="flex-start" wrap="nowrap">
                            <Group gap="xs" wrap="nowrap">
                              <ThemeIcon color="brand" variant="light" size={40} radius="md">
                                <Users size={20} />
                              </ThemeIcon>
                              <div>
                                <Title order={4} fz={16} fw={600}>
                                  {grp.name}
                                </Title>
                                <Text fz="xs" c="dimmed" lineClamp={1}>
                                  {grp.description || "Shared Vault Group"}
                                </Text>
                              </div>
                            </Group>

                            <Badge
                              color={grp.myRole === "owner" ? "brand" : "gray"}
                              variant="light"
                              size="sm"
                            >
                              {grp.myRole}
                            </Badge>
                          </Group>

                          {grp.code && (
                            <Box
                              mt="sm"
                              p="xs"
                              style={{
                                borderRadius: "var(--mantine-radius-md)",
                                background: "color-mix(in srgb, var(--mantine-color-body) 80%, var(--mantine-color-default-border))",
                              }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Group justify="space-between" align="center">
                                <Text fz="xs" c="dimmed" fw={500}>
                                  Code: <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{grp.code}</span>
                                </Text>
                                <CopyButton value={grp.code}>
                                  {({ copied, copy }) => (
                                    <Tooltip label={copied ? "Copied!" : "Copy Invite Code"}>
                                      <ActionIcon
                                        variant="subtle"
                                        color={copied ? "teal" : "gray"}
                                        size="sm"
                                        onClick={copy}
                                      >
                                        {copied ? <Check size={14} /> : <Copy size={14} />}
                                      </ActionIcon>
                                    </Tooltip>
                                  )}
                                </CopyButton>
                              </Group>
                            </Box>
                          )}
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
                  component={Link}
                  to="/"
                  color="brand"
                  size="sm"
                  radius="md"
                  leftSection={<Plus size={16} />}
                >
                  Upload New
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
                    <Button component={Link} to="/" color="brand" radius="md" mt="xs">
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
                            {f.isEncrypted ? (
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

                              <Tooltip label="Open Download Page">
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

                              <Tooltip label="Delete & Revoke File">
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
          title="Create a New Secure Group"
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
                  description="Key shares needed"
                  value={newGroupThreshold}
                  onChange={setNewGroupThreshold}
                  min={1}
                  max={10}
                  radius="md"
                />
                <NumberInput
                  label="Total Members (n)"
                  description="Initial capacity"
                  value={newGroupTotal}
                  onChange={setNewGroupTotal}
                  min={1}
                  max={20}
                  radius="md"
                />
              </Group>

              <Button type="submit" color="brand" radius="md" loading={isSubmitting} mt="xs">
                Create Group & Generate Code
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
              <Card withBorder radius="md" p="sm" bg="var(--mantine-color-brand-light)">
                <Group justify="space-between" align="center">
                  <div>
                    <Text fz="xs" c="dimmed" tt="uppercase" fw={600}>
                      Group Invite Code
                    </Text>
                    <Group gap="xs">
                      <Text fz="lg" fw={700} className="font-mono">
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
                    <Badge color="brand" variant="filled">
                      Role: {selectedGroupDetails.myRole}
                    </Badge>
                    <Button
                      variant="subtle"
                      color="red"
                      size="xs"
                      onClick={() => handleLeaveGroup(selectedGroupDetails.group.id)}
                    >
                      {selectedGroupDetails.myRole === "owner" ? "Delete Group" : "Leave Group"}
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
                </Group>

                {/* Quick add file to this group */}
                <Group gap="xs" mb="sm">
                  <TextInput
                    placeholder="Enter file token to attach (from My Vault)"
                    value={shareFileToken}
                    onChange={(e) => setShareFileToken(e.target.value)}
                    size="xs"
                    radius="md"
                    style={{ flex: 1 }}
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
                  <Text fz="xs" c="dimmed" ta="center" py="md">
                    No files shared in this group yet. Upload a file or attach one above!
                  </Text>
                ) : (
                  <Stack gap="xs">
                    {selectedGroupDetails.group.files.map((file) => (
                      <Card key={file.id} withBorder radius="sm" p="xs">
                        <Group justify="space-between" align="center">
                          <Group gap="xs">
                            <ThemeIcon size={30} radius="md" color="brand" variant="light">
                              <FileText size={16} />
                            </ThemeIcon>
                            <div>
                              <Text fz="xs" fw={600}>
                                {file.originalName}
                              </Text>
                              <Text fz={10} c="dimmed">
                                {formatBytes(file.sizeBytes)} • Uploaded by {file.user?.name || "Member"}
                              </Text>
                            </div>
                          </Group>

                          <Group gap="xs">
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
      </Stack>
    </Container>
  );
}
