"use strict";

// Renders map speech/monologue bubbles, daily dialogue feed, and annual layers / abstract memory archive.
(function (global) {
  const V = global.AgentpiaViewer;
  const attr = V.esc;

  const KIND_META = {
    contact: { icon: "💬", label: "会話", bg: "#fffdf2", stroke: "#3b82f6" },
    encounter: { icon: "🤝", label: "遭遇", bg: "#f0fdf4", stroke: "#16a34a" },
    joint: { icon: "🗣️", label: "共同", bg: "#eff6ff", stroke: "#2563eb" },
    public: { icon: "📢", label: "公開", bg: "#faf5ff", stroke: "#9333ea" },
    solo: { icon: "💭", label: "独り言", bg: "#f8fafc", stroke: "#64748b" },
  };

  const CHANNEL_JP = {
    oral: { label: "口伝", cls: "warn" },
    lineage: { label: "家系継承", cls: "ok" },
    archive: { label: "公的記録", cls: "" },
    artifact: { label: "物理痕跡", cls: "ok" },
  };

  function getDayDialogues(weekKey, day) {
    const dlg = V.state.bundle && V.state.bundle.dialogues;
    if (!dlg) return [];
    const dkey = weekKey + "-D" + String(day).padStart(2, "0");
    const exact = dlg.by_day?.[dkey];
    if (Array.isArray(exact)) return exact;
    const legacy = dlg.by_week?.[weekKey];
    if (!Array.isArray(legacy)) return [];
    return legacy.filter(item => /^\d+$/.test(String(item?.day)) && Number(item.day) === Number(day));
  }

  function truncateLine(text, maxLen) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    return clean.length > maxLen ? clean.slice(0, maxLen - 1) + "…" : clean;
  }

  function buildSpeechBubblesMarkup(ctx, speakerCoords) {
    const weekKey = V.currentTimeKey();
    if (!weekKey || !speakerCoords || !speakerCoords.size) return "";
    const list = getDayDialogues(weekKey, ctx.day || 1);
    if (!list.length) return "";

    const bySpeaker = new Map();
    for (const item of list) {
      if (!speakerCoords.has(item.speaker)) continue;
      const prev = bySpeaker.get(item.speaker);
      if (!prev || (prev.kind === "solo" && item.kind !== "solo")) {
        bySpeaker.set(item.speaker, item);
      }
    }

    let s = '<g class="world-speech-bubbles" pointer-events="none">';
    let drawn = 0;
    for (const [speaker, item] of bySpeaker.entries()) {
      if (drawn >= 8) break;
      const pos = speakerCoords.get(speaker);
      if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) continue;
      const meta = item.category === "report" ? { icon: "📋", label: "活動記録", bg: "#f1f5f9", stroke: "#475569" } : (KIND_META[item.kind] || KIND_META.solo);
      const dispText = item.text_ja || (V.jp ? V.jp.dialogueText(item.text, item.kind) : item.text);
      const snippet = truncateLine(dispText, 24);
      const bx = pos.x;
      const by = pos.y - 44 - (drawn % 2) * 14;
      const bw = Math.max(88, Math.min(182, snippet.length * 6.4 + 26));
      const bh = 22;
      const rx = (bx - bw / 2).toFixed(1);
      const ry = (by - bh).toFixed(1);
      const dash = item.kind === "solo" ? ' stroke-dasharray="3 2"' : "";
      s +=
        `<g transform="translate(0 0)">` +
        `<rect x="${rx}" y="${ry}" width="${bw.toFixed(1)}" height="${bh}" rx="8" fill="${meta.bg}" fill-opacity="0.93" stroke="${meta.stroke}" stroke-width="1.2"${dash}/>` +
        `<path d="M${(bx - 4).toFixed(1)} ${by.toFixed(1)} L${bx.toFixed(1)} ${(by + 6).toFixed(1)} L${(bx + 4).toFixed(1)} ${by.toFixed(1)} Z" fill="${meta.bg}" stroke="${meta.stroke}" stroke-width="1"/>` +
        `<text x="${bx.toFixed(1)}" y="${(by - 7).toFixed(1)}" font-size="8.6" font-weight="600" text-anchor="middle" fill="#1e293b">` +
        `${meta.icon} ${attr(snippet)}</text></g>`;
      drawn += 1;
    }
    return s + "</g>";
  }

  function renderDialogueFeed(weekKey, day) {
    const el = document.getElementById("worldDialogueFeed");
    if (!el) return;
    const list = getDayDialogues(weekKey, day);
    if (!list.length) {
      el.innerHTML = '<div class="muted">この日の会話・独り言記録はまだありません。</div>';
      return;
    }
    const maxItems = 30;
    const rows = list.slice(0, maxItems).map(item => {
      const meta = item.category === "report" ? { icon: "📋", label: "活動記録", bg: "#f1f5f9", stroke: "#475569" } : (KIND_META[item.kind] || KIND_META.solo);
      const toTxt = item.listeners && item.listeners.length ? " → " + item.listeners.join("・") : "";
      const locTxt = item.location ? " · " + (V.jp ? V.jp.location(item.location) : item.location) : "";
      const bodyTxt = item.text_ja || (V.jp ? V.jp.dialogueText(item.text, item.kind) : item.text);
      const origTitle = item.text_ja && item.text && item.text_ja !== item.text ? ' title="' + attr(item.text) + '"' : "";
      return (
        '<div class="world-feed-item" style="border-left-color:' + meta.stroke + ';"' + origTitle + ">" +
        '<span class="badge">' + meta.icon + " " + attr(meta.label) + "</span> " +
        "<strong>" + attr(item.speaker) + attr(toTxt) + "</strong>" +
        '<span class="muted"> (' + attr(item.time) + attr(locTxt) + ")</span>" +
        '<div style="margin-top:3px;font-size:12px;line-height:1.45;">' + attr(bodyTxt) + "</div></div>"
      );
    });
    const more = list.length > maxItems ? '<div class="muted">他 ' + (list.length - maxItems) + " 件</div>" : "";
    el.innerHTML = rows.join("") + more;
  }

  function buildMicroclimateOverlayMarkup(ctx) {
    const sp = ctx && ctx.spSnap;
    if (!sp) return "";
    let s = '<g class="world-microclimate-overlay" pointer-events="none">';
    const terrain = (sp.layers && sp.layers.terrain) || [];
    for (const z of terrain) {
      const zt = String(z.zone_type || z.kind || "");
      const zx = Number(z.x);
      const zy = Number(z.y);
      const r = Number(z.radius || 0);
      if (!Number.isFinite(zx) || !Number.isFinite(zy) || r <= 0) continue;
      if (zt === "mountain") {
        s += `<circle cx="${zx}" cy="${zy}" r="${r}" fill="rgba(120,113,108,0.16)" stroke="#78716c" stroke-dasharray="5 3" stroke-width="1.2"/>`;
        s += `<text x="${zx}" y="${zy - r + 14}" font-size="9" font-weight="700" text-anchor="middle" fill="#57534e">⛰️ ${attr(z.name || "山地")}</text>`;
      } else if (zt === "highland") {
        s += `<circle cx="${zx}" cy="${zy}" r="${r}" fill="rgba(163,230,53,0.10)" stroke="#65a30d" stroke-dasharray="4 3" stroke-width="1"/>`;
        s += `<text x="${zx}" y="${zy - r + 14}" font-size="9" font-weight="700" text-anchor="middle" fill="#4d7c0f">🏔️ ${attr(z.name || "高台")}</text>`;
      } else if (zt === "lowland") {
        s += `<circle cx="${zx}" cy="${zy}" r="${r}" fill="rgba(14,165,233,0.11)" stroke="#0284c7" stroke-dasharray="3 3" stroke-width="1"/>`;
        s += `<text x="${zx}" y="${zy + r - 6}" font-size="9" font-weight="700" text-anchor="middle" fill="#0369a1">💧 ${attr(z.name || "低湿地")}</text>`;
      }
    }
    const hazards = (sp.environment && sp.environment.active_hazards) || [];
    const locs = sp.locations || {};
    for (const hz of hazards) {
      const loc = locs[hz.location_id];
      if (!loc || !Number.isFinite(Number(loc.x)) || !Number.isFinite(Number(loc.y))) continue;
      const hx = Number(loc.x);
      const hy = Number(loc.y) - Number(loc.height || 30) * 0.5 - 8;
      const tags = (hz.hazards || []).map(h => (h === "mold" ? "🍄カビ" : h === "wood_rot" ? "🪵腐敗" : "⛰️崩落")).join(" ");
      s += `<rect x="${(hx - 34).toFixed(1)}" y="${(hy - 12).toFixed(1)}" width="68" height="14" rx="5" fill="#fef2f2" stroke="#dc2626" stroke-width="1"/>`;
      s += `<text x="${hx.toFixed(1)}" y="${(hy - 2).toFixed(1)}" font-size="8" font-weight="700" text-anchor="middle" fill="#991b1b">${attr(tags)}</text>`;
    }
    return s + "</g>";
  }

  function renderYearLayersAndArchiveHtml() {
    const bundle = V.state.bundle || {};
    const targetYW = V.currentYW();
    const maxY = targetYW ? targetYW[0] : 999999;
    const years = (bundle.year_layers || []).filter(y => Number(y.year || 0) <= maxY);
    const records = (bundle.memory_archive || []).filter(r => Number(r.year || 0) <= maxY);
    const env = (bundle.spatial && bundle.spatial.latest && bundle.spatial.latest.environment) || {};
    const lcReg = env.lifecycle_registry || {};
    const lifeProcs = env.life_processes || [];
    const activeProcs = lifeProcs.filter(p => p.status === "active");
    const wellbeingBar =
      '<div class="pill-list" style="margin:6px 0 10px;">' +
      '<span class="pill">平均睡眠の質: ' + attr(env.avg_sleep_quality ?? "-") + "</span>" +
      '<span class="pill">世帯(結婚): ' + attr((lcReg.marriages || []).length) + "組</span>" +
      '<span class="pill">次世代(出生): ' + attr((lcReg.children || []).length) + "人</span>" +
      '<span class="pill">進行中ライフ: ' + attr(activeProcs.length) + "件</span>" +
      '<span class="pill">食料備蓄: ' + attr(env.food_stock ?? 0) + "</span>" +
      '<span class="pill">環境警告: ' + attr((env.active_hazards || []).length) + "件</span></div>";

    let procHtml = "";
    if (lifeProcs.length) {
      procHtml = '<h3 style="margin-top:6px;">進行中・最近のライフプロセス（リアル週単位: ' + lifeProcs.length + "件）</h3>" +
        "<table><thead><tr><th>種別</th><th>段階</th><th>対象</th><th>進捗（週）</th><th>場所/備考</th></tr></thead><tbody>" +
        lifeProcs.slice(-12).reverse().map(p => {
          const badgeCls = p.status === "completed" ? "ok" : "warn";
          return "<tr><td><strong>" + attr(p.label_ja || p.kind) + '</strong></td><td><span class="badge ' + badgeCls + '">' + attr(p.stage_ja || p.stage) + "</span></td>" +
            "<td>" + attr((p.actors || []).join("・") || "集落全体") + '</td><td class="mono">' + attr(p.elapsed_weeks) + " / " + attr(p.duration_weeks) + "週</td>" +
            '<td class="muted">' + attr(p.venue || (p.heavy_labor_allowed === false ? "重労働制限中" : "-")) + "</td></tr>";
        }).join("") + "</tbody></table>";
    }

    let html = wellbeingBar + procHtml + '<h3 style="margin-top:6px;">年の層（年次地層アーカイブ: ' + years.length + "年）</h3>";
    if (years.length) {
      html +=
        "<table><thead><tr><th>年</th><th>住民</th><th>施設</th><th>完了建築</th><th>Graph</th><th>気候</th><th>圧縮ファイル</th></tr></thead><tbody>" +
        years
          .map(
            y =>
              '<tr><td class="mono"><strong>' + attr(V.formatYearLabel ? V.formatYearLabel(y.year) : ("Y" + y.year)) + "</strong> (W" + attr(y.week) + ")</td>" +
              '<td class="mono">' + attr(y.agent_count) + "</td>" +
              '<td class="mono">' + attr(y.location_count) + "</td>" +
              '<td class="mono">' + attr(y.completed_projects) + "</td>" +
              '<td class="mono">' + attr(y.graph_nodes) + "N / " + attr(y.graph_edges) + "E</td>" +
              "<td>" + attr((y.season || "-") + "/" + (y.weather || "-")) + "</td>" +
              '<td class="mono">' + attr(y.compressed_file || "-") + "</td></tr>"
          )
          .join("") +
        "</tbody></table>";
    } else {
      html += '<div class="muted">年次地層はまだ封印されていません（年末完了時に自動圧縮生成されます）。</div>';
    }

    html += '<h3 style="margin-top:10px;">抽象記憶アーカイブ（口伝・家系・公的記録・物理痕跡: ' + records.length + "件）</h3>";
    if (records.length) {
      html +=
        "<table><thead><tr><th>年</th><th>継承チャネル</th><th>種別</th><th>題名 / 記録</th><th>関係者</th><th>鮮度</th></tr></thead><tbody>" +
        records
          .map(r => {
            const ch = CHANNEL_JP[r.channel] || { label: r.channel, cls: "" };
            const catJp = V.jp ? V.jp.category(r.category) : r.category;
            return (
              '<tr><td class="mono">' + attr(V.formatYearLabel ? V.formatYearLabel(r.year) : ("Y" + r.year)) + "</td>" +
              '<td><span class="badge ' + ch.cls + '">' + attr(ch.label) + "</span></td>" +
              '<td><span class="badge">' + attr(catJp) + "</span></td>" +
              "<td><strong>" + attr(r.title_ja || r.title) + '</strong><div class="muted">' + attr(r.summary_ja || r.summary) + "</div></td>" +
              "<td>" + attr((r.actors || []).join(", ") || "-") + "</td>" +
              '<td class="mono">' + Math.round(Number(r.fidelity ?? 1) * 100) + "%</td></tr>"
            );
          })
          .join("") +
        "</tbody></table>";
    } else {
      html += '<div class="muted">抽象記憶はまだ蒸留されていません。</div>';
    }
    return html;
  }

  V.worldSpeechAndHistory = {
    getDayDialogues,
    buildMicroclimateOverlayMarkup,
    buildSpeechBubblesMarkup,
    renderDialogueFeed,
    renderYearLayersAndArchiveHtml,
  };
})(window);
