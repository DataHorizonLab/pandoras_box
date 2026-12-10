"use strict";

// Intraday movement segment interpolation and route timing helpers (never fabricates unrecorded motion).
(function (global) {
  const V = global.AgentpiaViewer;

  function formatMinuteHHMM(min) {
    const m = ((Math.floor(Number(min || 0)) % 1440) + 1440) % 1440;
    return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  }

  function validTimedMovements(dayMovements) {
    return (dayMovements || []).filter(
      m =>
        (m.status === "completed" || m.status === "started") &&
        Array.isArray(m.segments) &&
        m.segments.length > 0
    );
  }

  function computeDayMovementBounds(dayMovements) {
    const valid = validTimedMovements(dayMovements);
    const hasMovements = valid.length > 0;
    const minStart = valid.reduce((acc, m) => Math.min(acc, Number(m.start_minute ?? 480)), 480);
    const maxEnd = valid.reduce((acc, m) => Math.max(acc, Number(m.end_minute || 0)), 1140);
    const dayRollMin = Math.min(1439, Math.max(1140, maxEnd + 30));
    return {
      hasMovements,
      minStart,
      maxEnd,
      dayRollMin,
      leadStartMinute: Math.max(0, minStart - 12),
    };
  }

  function sampleMovementSegment(mv, minute) {
    const segs = Array.isArray(mv.segments) ? mv.segments : [];
    const path = Array.isArray(mv.path) ? mv.path : [];
    if (!segs.length) {
      const pt = path[path.length - 1] || path[0];
      return pt ? { x: Number(pt[0]), y: Number(pt[1]), facingLeft: false } : null;
    }
    if (minute <= Number(segs[0].start_minute)) {
      return {
        x: Number(segs[0].from[0]),
        y: Number(segs[0].from[1]),
        facingLeft: Number(segs[0].to[0]) < Number(segs[0].from[0]),
      };
    }
    for (const seg of segs) {
      const st = Number(seg.start_minute);
      const et = Number(seg.end_minute);
      if (minute >= st && minute <= et) {
        const ratio = et > st ? Math.max(0, Math.min(1, (minute - st) / (et - st))) : 1;
        const x1 = Number(seg.from[0]);
        const y1 = Number(seg.from[1]);
        const x2 = Number(seg.to[0]);
        const y2 = Number(seg.to[1]);
        return {
          x: x1 + (x2 - x1) * ratio,
          y: y1 + (y2 - y1) * ratio,
          facingLeft: x2 - x1 < -0.2,
          roadId: seg.road_id || null,
          bridgeId: seg.bridge_id || null,
          surface: seg.surface || null,
        };
      }
    }
    const last = segs[segs.length - 1];
    return {
      x: Number(last.to[0]),
      y: Number(last.to[1]),
      facingLeft: Number(last.to[0]) < Number(last.from[0]),
    };
  }

  function resolveAgentIntradayState(sa, agentMovements, agentWindows, byId, minute, statusJp) {
    const status = (sa && sa.status) || "unknown";
    const isConfirmed =
      (status === "activity_confirmed" || status === "observer_confirmed" || status === "observer_override") &&
      typeof sa?.x === "number" &&
      typeof sa?.y === "number";
    let locObj = sa?.location_id ? byId.get(sa.location_id) || null : null;
    let px = isConfirmed ? sa.x : null;
    let py = isConfirmed ? sa.y : null;
    let intradayState = isConfirmed ? "staying" : "unknown";
    let facingLeft = false;
    let activeMovement = null;
    let destinationLoc = null;
    let etaMinute = null;
    let currentActivityName = null;
    const blockedMovements = agentMovements.filter(
      m => m.status === "blocked" || m.status === "cancelled"
    );

    // Strictly interpolate ONLY from recorded timed movement segments (never fabricate motion)
    const completedOrStarted = agentMovements.filter(
      m => m.status === "completed" || m.status === "started"
    );
    if (completedOrStarted.length > 0) {
      let matchedMoving = null;
      let lastCompleted = null;
      for (const mv of completedOrStarted) {
        const st = Number(mv.start_minute ?? 0);
        const et = Number(mv.end_minute ?? st);
        if (minute >= st && minute <= et && Array.isArray(mv.segments) && mv.segments.length > 0) {
          matchedMoving = mv;
          break;
        }
        if (minute > et) {
          lastCompleted = mv;
        }
      }
      if (matchedMoving) {
        const sample = sampleMovementSegment(matchedMoving, minute);
        if (sample) {
          px = sample.x;
          py = sample.y;
          facingLeft = Boolean(sample.facingLeft);
          intradayState = "moving";
          activeMovement = matchedMoving;
          destinationLoc = matchedMoving.to_location_id
            ? byId.get(matchedMoving.to_location_id) || null
            : null;
          etaMinute = Number(matchedMoving.end_minute);
          currentActivityName = matchedMoving.activity_name || null;
          locObj = null;
        }
      } else if (lastCompleted) {
        const dst = lastCompleted.to_location_id ? byId.get(lastCompleted.to_location_id) || null : null;
        if (dst && typeof dst.x === "number" && typeof dst.y === "number") {
          locObj = dst;
          px = dst.x;
          py = dst.y;
          const activeWin = agentWindows.find(
            w => minute >= Number(w.start_minute) && minute <= Number(w.end_minute)
          );
          if (activeWin) {
            intradayState = "acting";
            currentActivityName = activeWin.activity_name || null;
          } else {
            intradayState = "staying";
          }
        }
      } else {
        const firstMv = completedOrStarted[0];
        const src = firstMv.from_location_id ? byId.get(firstMv.from_location_id) || null : null;
        if (src && typeof src.x === "number" && typeof src.y === "number") {
          locObj = src;
          px = src.x;
          py = src.y;
          intradayState = "idle";
        }
      }
    }

    const stateLabel =
      intradayState === "moving"
        ? "移動中"
        : intradayState === "acting"
          ? "活動中"
          : blockedMovements.length && intradayState !== "moving"
            ? "待機（移動不能あり）"
            : statusJp[status] || status;

    return {
      status,
      locObj,
      px,
      py,
      intradayState,
      facingLeft,
      activeMovement,
      destinationLoc,
      etaMinute,
      currentActivityName,
      blockedMovements,
      stateLabel,
    };
  }

  function summarizeDayMovements(ctx) {
    let movingNow = 0;
    for (const p of ctx.placements.values()) {
      if (p.intradayState === "moving") movingNow++;
    }
    const blockedCount = (ctx.dayMovements || []).filter(
      m => m.status === "blocked" || m.status === "cancelled"
    ).length;
    return { movingNow, blockedCount };
  }

  V.worldInterpolation = {
    formatMinuteHHMM,
    validTimedMovements,
    computeDayMovementBounds,
    sampleMovementSegment,
    resolveAgentIntradayState,
    summarizeDayMovements,
  };
})(window);
