import { writeFile } from "node:fs/promises";

const username = process.env.PROFILE_USERNAME || "oWinnieo";
const primaryToken = process.env.METRICS_TOKEN || "";
const fallbackToken = process.env.GITHUB_TOKEN || "";
const outputPath = process.env.METRICS_SVG || "github-metrics.svg";

const query = `
query($login: String!) {
  user(login: $login) {
    repositories(
      ownerAffiliations: [OWNER, ORGANIZATION_MEMBER, COLLABORATOR]
      isFork: false
      first: 100
      orderBy: { field: PUSHED_AT, direction: DESC }
    ) {
      totalCount
      nodes {
        isArchived
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
    contributionsCollection {
      totalPullRequestContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
    }
  }
}
`;

function escapeXml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[ch]);
}

async function fetchGraphQL(token) {
  const headers = {
    "Content-Type": "application/json",
    "User-Agent": "owinnieo-compact-metrics",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers,
    body: JSON.stringify({ query, variables: { login: username } }),
  });

  if (response.status === 401) return { unauthorized: true };
  if (!response.ok) {
    throw new Error(`GitHub GraphQL request failed (${response.status})`);
  }
  const payload = await response.json();
  if (payload.errors?.length) {
    throw new Error(`GitHub GraphQL error: ${payload.errors[0].message}`);
  }
  return { data: payload.data };
}

function activityFill(count) {
  if (!count) return { fill: "#8c8279", opacity: "0.16" };
  if (count <= 2) return { fill: "#9be9a8", opacity: "0.92" };
  if (count <= 5) return { fill: "#40c463", opacity: "0.92" };
  if (count <= 10) return { fill: "#30a14e", opacity: "0.92" };
  return { fill: "#216e39", opacity: "0.92" };
}

let result = primaryToken ? await fetchGraphQL(primaryToken) : { unauthorized: true };
if (result.unauthorized) {
  if (!fallbackToken) {
    throw new Error("No valid GitHub token available (METRICS_TOKEN unauthorized/missing and GITHUB_TOKEN unset).");
  }
  if (primaryToken) {
    console.warn("METRICS_TOKEN returned 401; falling back to GITHUB_TOKEN.");
  }
  result = await fetchGraphQL(fallbackToken);
  if (result.unauthorized) {
    throw new Error("GITHUB_TOKEN also returned 401.");
  }
}

const user = result.data.user;
const repoCount = user.repositories.totalCount;
const contributions = user.contributionsCollection.contributionCalendar.totalContributions;
const pullRequests = user.contributionsCollection.totalPullRequestContributions;

const allDays = user.contributionsCollection.contributionCalendar.weeks.flatMap(
  (week) => week.contributionDays,
);
const recent14 = allDays.slice(-14);

const langTotals = new Map();
const langColors = new Map();
for (const repo of user.repositories.nodes) {
  if (repo.isArchived) continue;
  for (const edge of repo.languages.edges) {
    const name = edge.node.name;
    langTotals.set(name, (langTotals.get(name) || 0) + edge.size);
    if (!langColors.has(name)) langColors.set(name, edge.node.color || "#9a928c");
  }
}

const totalBytes = [...langTotals.values()].reduce((sum, v) => sum + v, 0) || 1;
const sorted = [...langTotals.entries()]
  .sort((a, b) => b[1] - a[1])
  .map(([name, size]) => ({
    name,
    pct: (size / totalBytes) * 100,
    color: langColors.get(name) || "#9a928c",
  }));

const top5 = sorted.slice(0, 5);
const top5Pct = top5.reduce((sum, item) => sum + item.pct, 0);
const otherPct = Math.max(0, 100 - top5Pct);
const items = otherPct >= 0.5
  ? [...top5, { name: "Other", pct: otherPct, color: "#c7bfb8" }]
  : top5;

const barWidth = 904;
let cursor = 0;
const barRects = items.map((item, idx) => {
  const width = idx === items.length - 1
    ? Math.max(0, barWidth - cursor)
    : Number(((item.pct / 100) * barWidth).toFixed(1));
  const rect = `<rect x="${cursor.toFixed(1)}" y="12" width="${width.toFixed(1)}" height="10" fill="${escapeXml(item.color)}" />`;
  cursor += width;
  return rect;
}).join("\n      ");

const pillRects = recent14.map((day, idx) => {
  const { fill, opacity } = activityFill(day.contributionCount);
  const title = `${day.date} · ${day.contributionCount}`;
  return `<rect x="${idx * 18}" y="0" width="14" height="14" rx="3.5" fill="${fill}" opacity="${opacity}"><title>${escapeXml(title)}</title></rect>`;
}).join("\n      ");

const slotWidth = Math.floor(904 / Math.max(items.length, 1));
const legendItems = items.map((item, idx) => {
  const x = idx * slotWidth;
  const labelWidth = Math.max(36, Math.round(item.name.length * 7.4) + 8);
  return [
    `<circle cx="${x + 5}" cy="-4" r="4.5" fill="${escapeXml(item.color)}" />`,
    `<text class="t-label" x="${x + 16}" y="0">${escapeXml(item.name)}</text>`,
    `<text class="t-val" x="${x + 16 + labelWidth}" y="0">${item.pct.toFixed(1)}%</text>`,
  ].join("\n      ");
}).join("\n\n      ");

const today = new Date().toISOString().slice(0, 10);
const formattedContribs = contributions.toLocaleString("en-US");
const descLangs = items.map((i) => `${i.name} ${i.pct.toFixed(1)}%`).join(", ");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="168" viewBox="0 0 960 168" role="img" aria-labelledby="title desc">
  <title id="title">${escapeXml(username)} — Compact GitHub Overview</title>
  <desc id="desc">${escapeXml(formattedContribs)} contributions in the past year across ${repoCount} original repositories. Top languages: ${escapeXml(descLangs)}.</desc>
  <style>
    .t-title { font: 700 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; fill: #c96f53; }
    .t-sub   { font: 500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; fill: #7d7570; }
    .t-label { font: 600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; fill: #7d7570; }
    .t-val   { font: 500 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; fill: #8f8781; }
    .t-foot  { font: 400 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; fill: #9a928c; }
    .frame   { fill: none; stroke: #8c8279; stroke-opacity: 0.24; stroke-width: 1.25; }
    .divider { stroke: #8c8279; stroke-opacity: 0.18; stroke-width: 1; }
  </style>

  <rect class="frame" x="1" y="1" width="958" height="166" rx="16" />

  <g transform="translate(28, 36)">
    <text class="t-title" x="0" y="0">${escapeXml(username)}</text>
    <text class="t-sub" x="104" y="0">${escapeXml(formattedContribs)} contributions (past year)  ·  ${repoCount} repos  ·  ${pullRequests} PRs</text>

    <g transform="translate(652, -13)">
      ${pillRects}
    </g>
  </g>

  <line class="divider" x1="28" y1="58" x2="932" y2="58" />

  <g transform="translate(28, 84)">
    <text class="t-label" x="0" y="0">Top Languages</text>
    <text class="t-foot" x="904" y="0" text-anchor="end">original repos · updated ${today}</text>

    <clipPath id="barClip">
      <rect x="0" y="12" width="904" height="10" rx="5" />
    </clipPath>
    <g clip-path="url(#barClip)">
      ${barRects}
    </g>

    <g transform="translate(0, 44)">
      ${legendItems}
    </g>
  </g>
</svg>
`;

await writeFile(outputPath, svg, "utf8");
console.log(`Generated compact ${outputPath}: ${formattedContribs} contributions, ${repoCount} repos, ${items.length} language buckets.`);
