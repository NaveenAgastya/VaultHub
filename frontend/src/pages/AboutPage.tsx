import { Link } from "react-router-dom";
import { Box, Button, Stack, Text } from "@mantine/core";
import { PageShell } from "../components/PageSheel";
import { Illustration } from "../components/Illustration";
import { Term } from "../components/Term";

export function AboutPage() {
  return (
    <PageShell center title="About VaultHub" subtitle="Built with one simple belief: your files belong to you, not me.">
      <Box mt={-20} mb={20} ta="center" style={{ transform: "scale(1.4)", transformOrigin: "center" }}>
        <Illustration src="/illustrations/about-us.svg" alt="About VaultHub" />
      </Box>

      <Stack gap="md">
        <Text fz="sm" c="dimmed" lh={1.8}>
          <Text component="span" fw={700} c="var(--mantine-color-text)">Who I am: </Text>
          I built VaultHub because I kept running into the same problem: every cloud service I used for sending files kept the files forever, scanned them, or required creating an account first. I wanted the opposite: send a file, share a link, and have it disappear when done. So I built it myself with true zero-knowledge privacy and Shamir's threshold security.
        </Text>

        <Text fz="sm" c="dimmed" lh={1.8}>
          <Text component="span" fw={700} c="var(--mantine-color-text)">What I believe: </Text>
          A file you send is yours, not mine. I never read it, never scan it, and never train AI models on it. Files are locked on your device with{" "}
          <Term tip="The industry-standard authenticated encryption. It scrambles the data and attaches a tamper-evident seal.">AES-GCM</Term>{" "}
          before they leave your browser, and only the people you choose can open them. When a link expires or reaches its download limit, the file is permanently deleted from storage. Temporary is the point.
        </Text>

        <Text fz="sm" c="dimmed" lh={1.8}>
          <Text component="span" fw={700} c="var(--mantine-color-text)">Where the idea comes from: </Text>
          VaultHub is inspired by Firefox Send, the open-source project that proved files can be shared as ephemeral links. I built this platform properly: client-side authenticated encryption, custom expiration timers, automated S3 lifecycle deletion, and multi-party Shamir's Secret Sharing threshold vaults.
        </Text>

        <Text fz="sm" c="dimmed" lh={1.8}>
          <Text component="span" fw={700} c="var(--mantine-color-text)">Who it is for: </Text>
          Students and teachers, freelancers and clients, families, developers, creators, clinics, and teams. Anyone who believes their private documents should not live on the internet forever.
        </Text>
      </Stack>

      <Box ta="center" mt="lg">
        <Button 
          component={Link} 
          to="/how" 
          variant="outline" 
          color="blue"
          radius="md" 
          size="sm"
          styles={{
            root: {
              borderColor: "var(--mantine-color-blue-6)",
              color: "var(--mantine-color-blue-6)",
              transition: "all 0.2s ease",
              ":hover": {
                backgroundColor: "var(--mantine-color-blue-6)",
                color: "white",
                borderColor: "var(--mantine-color-blue-6)",
              },
            },
          }}
        >
          How VaultHub works, step by step
        </Button>
      </Box>
    </PageShell>
  );
}

export default AboutPage;
