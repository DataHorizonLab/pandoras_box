"use strict";

(function (V) {
  const H = V.hd2d;
  function speakerLabel(item) {
    const icon = item.kind === "solo" ? "💭" : ["joint", "encounter"].includes(item.kind) ? "🤝" : "💬";
    const shortName = String(item.shortName || item.speaker).trim().split(/\s+/)[0];
    return icon + " " + shortName;
  }

  H.projectHead = (head, camera, w, h) => {
    const point = head.clone().project(camera);
    if (![point.x, point.y, point.z].every(n => Math.abs(n) <= 1)) return null;
    return { x: (1 + point.x) * w / 2, y: (1 - point.y) * h / 2 };
  };

  H.speechOverlay = host => {
    let rows = [];
    let signature;
    let narrow;
    function updateText() {
      narrow = window.innerWidth < 560;
      const limit = narrow ? 20 : 26;
      for (const { body, chars } of rows) {
        body.textContent = chars.slice(0, limit).join("") + (chars.length > limit ? "…" : "");
      }
    }

    function refresh(ctx, anchors) {
      const week = V.currentTimeKey();
      const list = week ? V.worldSpeechAndHistory.getDayDialogues(week, ctx.day) : [];
      const speakers = new Map();
      for (const item of list) {
        if (!anchors.has(item?.speaker) || !(item.text_ja || item.text)) continue;
        if (!speakers.has(item.speaker) || speakers.get(item.speaker).kind === "solo") {
          speakers.set(item.speaker, item);
        }
      }
      const key = JSON.stringify([...speakers]);
      if (signature === key) return;
      signature = key;
      host.replaceChildren();
      rows = [...speakers.values()].map(item => {
        const node = document.createElement("div");
        node.className = "speech";
        const name = document.createElement("span");
        name.className = "speaker-name";
        name.textContent = speakerLabel(item);
        const body = document.createElement("span");
        body.className = "speech-text";
        node.append(name, body);
        const chars = Array.from(String(item.text_ja || item.text));
        node.style.visibility = "hidden";
        host.append(node);
        return { node, body, chars, speaker: item.speaker };
      });
      updateText();
    }

    function draw(camera, anchors) {
      if (host.hidden) return;
      if (narrow !== (window.innerWidth < 560)) updateText();
      const w = host.clientWidth;
      const h = host.clientHeight;
      const boxes = [];
      const selected = V.worldContext.worldUI.selectionKind === "agent" ? V.state.selectedAgentName : null;
      const visible = [];
      for (const row of rows) {
        const { speaker } = row;
        const head = anchors.get(speaker);
        const p = head && H.projectHead(head, camera, w, h);
        row.box = null;
        if (p) visible.push({ row, p, rank: speaker === selected ? -1 : camera.position.distanceToSquared(head) });
      }
      visible.sort((a, b) => a.rank - b.rank);
      for (const { row, p } of visible) {
        if (boxes.length >= (narrow ? 2 : 3)) break;
        const { node } = row;
        const half = node.offsetWidth / 2;
        const height = node.offsetHeight;
        const x = Math.max(half + 4, Math.min(w - half - 4, p.x));
        let y = Math.max(height + 74, p.y - 10);
        for (const box of boxes) {
          if (Math.abs(x - box.x) < half + box.half + 5 && y > box.y - box.height - 18 && y - height < box.y + 18) {
            y = box.y - box.height - 19;
          }
        }
        if (y - height < 74) continue;
        row.box = { x, y, half, height, tail: Math.max(3, Math.min(half * 2 - 16, p.x - x + half - 6)) };
        boxes.push(row.box);
        boxes.sort((a, b) => b.y - a.y);
      }
      for (const { node, box } of rows) {
        node.style.visibility = box ? "visible" : "hidden";
        if (!box) continue;
        node.style.left = box.x + "px";
        node.style.top = box.y + "px";
        node.style.setProperty("--tail", box.tail + "px");
      }
    }
    return { refresh, draw };
  };
})(window.AgentpiaViewer);
