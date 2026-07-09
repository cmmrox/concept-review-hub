import "server-only";

import { createConnection } from "node:net";

import { env } from "@/lib/env";

function sanitizeHeader(value: string) {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function dotStuff(value: string) {
  return value.replace(/\r?\n/g, "\r\n").replace(/^\./gm, "..");
}

function addressFromHeader(header: string) {
  const match = header.match(/<([^>]+)>/);
  return sanitizeHeader(match?.[1] ?? header);
}

function waitForLine(socket: ReturnType<typeof createConnection>) {
  return new Promise<string>((resolve, reject) => {
    const onData = (chunk: Buffer) => {
      cleanup();
      resolve(chunk.toString("utf8"));
    };
    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };
    const cleanup = () => {
      socket.off("data", onData);
      socket.off("error", onError);
    };
    socket.once("data", onData);
    socket.once("error", onError);
  });
}

async function sendCommand(socket: ReturnType<typeof createConnection>, command: string, expectedPrefix: string) {
  socket.write(`${command}\r\n`);
  const response = await waitForLine(socket);
  if (!response.startsWith(expectedPrefix)) {
    throw new Error(`SMTP command failed: ${command}`);
  }
}

export async function sendMail({
  to,
  subject,
  text,
}: {
  to: string;
  subject: string;
  text: string;
}) {
  if (!env.SMTP_HOST || !env.SMTP_PORT) {
    console.info("Email delivery skipped; no SMTP server configured.", {
      to,
      subject,
      text,
    });
    return;
  }

  const socket = createConnection({ host: env.SMTP_HOST, port: env.SMTP_PORT });

  await new Promise<void>((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("error", reject);
  });

  try {
    const greeting = await waitForLine(socket);
    if (!greeting.startsWith("220")) {
      throw new Error("SMTP server did not send a ready greeting.");
    }

    const fromAddress = addressFromHeader(env.SMTP_FROM);
    const safeTo = sanitizeHeader(to);
    const safeSubject = sanitizeHeader(subject);
    const message = [
      `From: ${sanitizeHeader(env.SMTP_FROM)}`,
      `To: ${safeTo}`,
      `Subject: ${safeSubject}`,
      "MIME-Version: 1.0",
      'Content-Type: text/plain; charset="UTF-8"',
      "",
      dotStuff(text),
    ].join("\r\n");

    await sendCommand(socket, "EHLO concept-review-hub.local", "250");
    await sendCommand(socket, `MAIL FROM:<${fromAddress}>`, "250");
    await sendCommand(socket, `RCPT TO:<${safeTo}>`, "250");
    await sendCommand(socket, "DATA", "354");
    await sendCommand(socket, `${message}\r\n.`, "250");
    await sendCommand(socket, "QUIT", "221");
  } finally {
    socket.end();
  }
}
