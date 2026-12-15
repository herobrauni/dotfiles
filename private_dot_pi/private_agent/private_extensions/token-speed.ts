/**
 * Token speed extension for pi.
 *
 * Adds output tokens per second to the built-in footer stats line. Uses
 * reported output tokens over total request time (including initial latency
 * and reasoning). Shows a throttled approximation once streaming is underway,
 * then the final measured speed when the response completes.
 */

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

const STATUS_KEY = "token-speed";
const LIVE_UPDATE_MS = 250;
const LIVE_MIN_ELAPSED_SEC = 0.5;
const AUTO_COMPACT_CACHE_MS = 1000;

function formatSpeed(speed: number): string | undefined {
	if (!Number.isFinite(speed) || speed <= 0) return undefined;
	return `${speed >= 100 ? Math.round(speed) : speed.toFixed(1)} tk/s`;
}

function sanitizeStatusText(text: string): string {
	return text
		.replace(/[\r\n\t]/g, " ")
		.replace(/ +/g, " ")
		.trim();
}

function formatTokens(count: number): string {
	if (count < 1000) return count.toString();
	if (count < 10000) return `${(count / 1000).toFixed(1)}k`;
	if (count < 1000000) return `${Math.round(count / 1000)}k`;
	if (count < 10000000) return `${(count / 1000000).toFixed(1)}M`;
	return `${Math.round(count / 1000000)}M`;
}

function formatCwdForFooter(cwd: string, home: string | undefined): string {
	if (!home) return cwd;
	const resolvedCwd = resolve(cwd);
	const resolvedHome = resolve(home);
	const relativeToHome = relative(resolvedHome, resolvedCwd);
	const isInsideHome =
		relativeToHome === "" ||
		(relativeToHome !== ".." &&
			!relativeToHome.startsWith(`..${sep}`) &&
			!isAbsolute(relativeToHome));
	if (!isInsideHome) return cwd;
	return relativeToHome === "" ? "~" : `~${sep}${relativeToHome}`;
}

type UsageLike = {
	input?: number;
	output?: number;
	cacheRead?: number;
	cacheWrite?: number;
	cost?: { total?: number };
};

function addUsage(
	totals: { input: number; output: number; cacheRead: number; cacheWrite: number; cost: number },
	usage: UsageLike | undefined,
): void {
	if (!usage) return;
	totals.input += usage.input ?? 0;
	totals.output += usage.output ?? 0;
	totals.cacheRead += usage.cacheRead ?? 0;
	totals.cacheWrite += usage.cacheWrite ?? 0;
	totals.cost += usage.cost?.total ?? 0;
}

let autoCompactCache: { at: number; enabled: boolean } | undefined;

function isAutoCompactionEnabled(cwd: string): boolean {
	const now = Date.now();
	if (autoCompactCache && now - autoCompactCache.at < AUTO_COMPACT_CACHE_MS) {
		return autoCompactCache.enabled;
	}
	let enabled = true;
	const agentDir = process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");
	for (const file of [join(agentDir, "settings.json"), join(cwd, ".pi", "settings.json")]) {
		try {
			const settings = JSON.parse(readFileSync(file, "utf8"));
			if (typeof settings?.compaction?.enabled === "boolean") {
				enabled = settings.compaction.enabled;
			}
		} catch {
			// Missing or unreadable settings: keep the default/previous value.
		}
	}
	autoCompactCache = { at: now, enabled };
	return enabled;
}

export default function tokenSpeedExtension(pi: ExtensionAPI) {
	let requestStartNs: bigint | undefined;
	let streamedChars = 0;
	let lastLiveUpdate = 0;
	let speedText: string | undefined;
	let requestFooterRender: (() => void) | undefined;

	const now = () => process.hrtime.bigint();
	const setSpeedText = (text: string | undefined) => {
		if (speedText === text) return;
		speedText = text;
		requestFooterRender?.();
	};

	pi.on("session_start", async (_event, ctx) => {
		requestStartNs = undefined;
		streamedChars = 0;
		lastLiveUpdate = 0;
		speedText = undefined;
		// Clear any status entry left by the old separate-line version.
		ctx.ui.setStatus(STATUS_KEY, undefined);
		if (ctx.mode !== "tui") return;

		ctx.ui.setFooter((tui, theme, footerData) => {
			requestFooterRender = () => tui.requestRender();
			const unsubscribe = footerData.onBranchChange(() => tui.requestRender());

			return {
				dispose() {
					unsubscribe();
					if (requestFooterRender) requestFooterRender = undefined;
				},
				invalidate() {},
				render(width: number): string[] {
					const model = ctx.model;
					const contextUsage = ctx.getContextUsage();
					const entries = ctx.sessionManager.getEntries();

					const usageTotals = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0 };
					let latestCacheHitRate: number | undefined;
					let lastPhysicalAssistant: AssistantMessage | undefined;

					for (const entry of entries) {
						if (entry.type === "usage") {
							addUsage(usageTotals, entry.usage);
						} else if (entry.type === "message" && entry.message.role === "assistant") {
							addUsage(usageTotals, entry.message.usage);
							const usage = entry.message.usage;
							const latestPromptTokens =
								(usage?.input ?? 0) + (usage?.cacheRead ?? 0) + (usage?.cacheWrite ?? 0);
							latestCacheHitRate =
								latestPromptTokens > 0 ? ((usage?.cacheRead ?? 0) / latestPromptTokens) * 100 : undefined;
							if (entry.message.api !== "pi-virtual") lastPhysicalAssistant = entry.message;
						} else if (
							entry.type === "message" &&
							entry.message.role === "toolResult" &&
							entry.message.usage
						) {
							addUsage(usageTotals, entry.message.usage);
						} else if (
							(entry.type === "branch_summary" || entry.type === "compaction") &&
							entry.usage
						) {
							addUsage(usageTotals, entry.usage);
						}
					}

					const contextWindow = contextUsage?.contextWindow ?? model?.contextWindow ?? 0;
					const contextPercentValue = contextUsage?.percent ?? 0;
					const contextPercent =
						contextUsage?.percent !== null && contextUsage?.percent !== undefined
							? contextPercentValue.toFixed(1)
							: "?";

					let pwd = formatCwdForFooter(
						ctx.sessionManager.getCwd(),
						process.env.HOME || process.env.USERPROFILE,
					);
					const branch = footerData.getGitBranch();
					if (branch) pwd = `${pwd} (${branch})`;
					const sessionName = ctx.sessionManager.getSessionName();
					if (sessionName) pwd = `${pwd} • ${sessionName}`;

					const statsParts: string[] = [];
					if (usageTotals.input) statsParts.push(`↑${formatTokens(usageTotals.input)}`);
					if (usageTotals.output) statsParts.push(`↓${formatTokens(usageTotals.output)}`);
					if (usageTotals.cacheRead) statsParts.push(`R${formatTokens(usageTotals.cacheRead)}`);
					if (usageTotals.cacheWrite) statsParts.push(`W${formatTokens(usageTotals.cacheWrite)}`);
					if (
						(usageTotals.cacheRead > 0 || usageTotals.cacheWrite > 0) &&
						latestCacheHitRate !== undefined
					) {
						statsParts.push(`CH${latestCacheHitRate.toFixed(1)}%`);
					}
					const usingSubscription = model?.provider === "kimi-coding";
					if (usageTotals.cost || usingSubscription) {
						statsParts.push(`$${usageTotals.cost.toFixed(3)}${usingSubscription ? " (sub)" : ""}`);
					}
					if (speedText) statsParts.push(speedText);

					let contextPercentStr: string;
					const autoIndicator = isAutoCompactionEnabled(ctx.cwd) ? " (auto)" : "";
					const contextPercentDisplay =
						contextPercent === "?"
							? `?/${formatTokens(contextWindow)}${autoIndicator}`
							: `${contextPercent}%/${formatTokens(contextWindow)}${autoIndicator}`;
					if (contextPercentValue > 90) {
						contextPercentStr = theme.fg("error", contextPercentDisplay);
					} else if (contextPercentValue > 70) {
						contextPercentStr = theme.fg("warning", contextPercentDisplay);
					} else {
						contextPercentStr = contextPercentDisplay;
					}
					statsParts.push(contextPercentStr);

					let statsLeft = statsParts.join(" ");
					let statsLeftWidth = visibleWidth(statsLeft);
					if (statsLeftWidth > width) {
						statsLeft = truncateToWidth(statsLeft, width, "...");
						statsLeftWidth = visibleWidth(statsLeft);
					}

					const minPadding = 2;
					const modelName = model?.id || "no-model";
					let rightSideWithoutProvider = modelName;
					if (model?.reasoning) {
						const thinkingLevel = ctx.thinkingLevel || "off";
						rightSideWithoutProvider =
							thinkingLevel === "off"
								? `${modelName} • thinking off`
								: `${modelName} • ${thinkingLevel}`;
					}
					if (model?.api === "pi-virtual" && lastPhysicalAssistant) {
						const level = lastPhysicalAssistant.thinkingLevel
							? ` • ${lastPhysicalAssistant.thinkingLevel}`
							: "";
						rightSideWithoutProvider += ` → ${lastPhysicalAssistant.responseModel ?? lastPhysicalAssistant.model}${level}`;
					}

					let rightSide = rightSideWithoutProvider;
					if (footerData.getAvailableProviderCount() > 1 && model) {
						rightSide = `(${model.provider}) ${rightSideWithoutProvider}`;
						if (statsLeftWidth + minPadding + visibleWidth(rightSide) > width) {
							rightSide = rightSideWithoutProvider;
						}
					}
					const rightSideWidth = visibleWidth(rightSide);
					const totalNeeded = statsLeftWidth + minPadding + rightSideWidth;
					let statsLine: string;
					if (totalNeeded <= width) {
						const padding = " ".repeat(width - statsLeftWidth - rightSideWidth);
						statsLine = statsLeft + padding + rightSide;
					} else {
						const availableForRight = width - statsLeftWidth - minPadding;
						if (availableForRight > 0) {
							const truncatedRight = truncateToWidth(rightSide, availableForRight, "");
							const truncatedRightWidth = visibleWidth(truncatedRight);
							const padding = " ".repeat(Math.max(0, width - statsLeftWidth - truncatedRightWidth));
							statsLine = statsLeft + padding + truncatedRight;
						} else {
							statsLine = statsLeft;
						}
					}

					const dimStatsLeft = theme.fg("dim", statsLeft);
					const remainder = statsLine.slice(statsLeft.length);
					const dimRemainder = theme.fg("dim", remainder);
					const pwdLine = truncateToWidth(theme.fg("dim", pwd), width, theme.fg("dim", "..."));
					const lines = [pwdLine, dimStatsLeft + dimRemainder];

					const extensionStatuses = footerData.getExtensionStatuses();
					if (extensionStatuses.size > 0) {
						const sortedStatuses = Array.from(extensionStatuses.entries())
							.sort(([a], [b]) => a.localeCompare(b))
							.map(([, text]) => sanitizeStatusText(text));
						lines.push(truncateToWidth(sortedStatuses.join(" "), width, theme.fg("dim", "...")));
					}
					return lines;
				},
			};
		});
	});

	pi.on("before_provider_request", async () => {
		requestStartNs = now();
		streamedChars = 0;
		lastLiveUpdate = 0;
	});

	pi.on("message_start", async (event) => {
		if (event.message.role !== "assistant") return;
		// Fallback for custom providers that skip before_provider_request.
		if (requestStartNs === undefined) {
			requestStartNs = now();
			streamedChars = 0;
			lastLiveUpdate = 0;
		}
	});

	pi.on("message_update", async (event) => {
		if (event.message.role !== "assistant" || requestStartNs === undefined) return;
		const streamEvent = event.assistantMessageEvent;
		if (
			streamEvent.type === "text_delta" ||
			streamEvent.type === "thinking_delta" ||
			streamEvent.type === "toolcall_delta"
		) {
			streamedChars += streamEvent.delta.length;
		} else if (
			streamEvent.type !== "text_end" &&
			streamEvent.type !== "thinking_end" &&
			streamEvent.type !== "toolcall_end"
		) {
			return;
		}

		const timestamp = Date.now();
		if (timestamp - lastLiveUpdate < LIVE_UPDATE_MS) return;
		lastLiveUpdate = timestamp;

		const elapsedSec = Number(now() - requestStartNs) / 1e9;
		if (elapsedSec < LIVE_MIN_ELAPSED_SEC) return;
		const usageOutput = streamEvent.partial.usage?.output ?? 0;
		const tokens = usageOutput > 0 ? usageOutput : streamedChars / 4;
		if (tokens < 1) return;
		const text = formatSpeed(tokens / elapsedSec);
		if (text) setSpeedText(`~${text}`);
	});

	pi.on("message_end", async (event) => {
		if (event.message.role !== "assistant") return;
		const outputTokens = event.message.usage?.output ?? 0;
		const start = requestStartNs;
		requestStartNs = undefined;
		streamedChars = 0;
		lastLiveUpdate = 0;
		if (!start || outputTokens <= 0) return;

		const elapsedSec = Number(now() - start) / 1e9;
		if (elapsedSec <= 0) return;
		const text = formatSpeed(outputTokens / elapsedSec);
		if (text) setSpeedText(text);
	});

	pi.on("model_select", async () => requestFooterRender?.());
	pi.on("thinking_level_select", async () => requestFooterRender?.());
}
