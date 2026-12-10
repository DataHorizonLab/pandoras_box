"use strict";

// World View time playback controller: single continuous requestAnimationFrame loop across movement and quiet days.
(function (global) {
  const V = global.AgentpiaViewer;
  const C = V.worldContext;
  const I = V.worldInterpolation;
  const { worldUI, worldEl } = C;

  function playbackSpeedProfile() {
    const msVal = Number(worldEl("worldSpeed")?.value) || 1200;
    if (msVal <= 120) return { minPerSec: 220, quietHold: 0.35 };
    if (msVal <= 300) return { minPerSec: 110, quietHold: 0.55 };
    if (msVal <= 650) return { minPerSec: 55, quietHold: 0.85 };
    return { minPerSec: 28, quietHold: 1.15 };
  }

  function createPlaybackController(callbacks) {
    const { renderWorldMap, renderIntradayFrameOnly } = callbacks;

    function stopPlayback() {
      if (worldUI.timer !== null) clearInterval(worldUI.timer);
      if (worldUI.rafId !== null) cancelAnimationFrame(worldUI.rafId);
      worldUI.timer = null;
      worldUI.rafId = null;
      worldUI.lastFrameMs = 0;
      const playBtn = worldEl("worldPlay");
      if (playBtn) {
        playBtn.textContent = "▶ 再生";
        playBtn.setAttribute("aria-pressed", "false");
      }
    }

    function stepDay(dir) {
      if (!V.state.bundle) return false;
      const maxDays = C.worldDays();
      const keys = V.state.bundle.timeline_keys || [];
      if (worldUI.day + dir >= 1 && worldUI.day + dir <= maxDays) {
        worldUI.day += dir;
        worldUI.minuteOfDay = dir > 0 ? 480 : 1080;
        renderWorldMap();
        return true;
      }
      const idx = V.state.selectedTimeIdx + dir;
      if (idx < 0 || idx >= keys.length) return false;
      V.state.selectedTimeIdx = idx;
      worldUI.day = dir > 0 ? 1 : C.worldDays();
      worldUI.minuteOfDay = dir > 0 ? 480 : 1080;
      const slider = worldEl("timeSlider");
      if (slider) slider.value = String(idx);
      V.renderAll();
      return true;
    }

    function advanceToNextDayOrStop(renderAfterLead) {
      if (!stepDay(1)) return false;
      const nextCtx = C.buildWorldContext();
      if (nextCtx.hasMovements) {
        const bounds = I.computeDayMovementBounds(nextCtx.dayMovements);
        worldUI.minuteOfDay = bounds.leadStartMinute;
        renderAfterLead();
      }
      return true;
    }

    function startPlayback() {
      if (!V.state.bundle) return;
      stopPlayback();
      const playBtn = worldEl("worldPlay");
      if (playBtn) {
        playBtn.textContent = "Ⅱ 停止";
        playBtn.setAttribute("aria-pressed", "true");
      }

      const keys = V.state.bundle.timeline_keys || [];
      const curCtx = C.buildWorldContext();
      // If at very end of timeline, loop cleanly back to the start
      if (
        V.state.selectedTimeIdx >= keys.length - 1 &&
        worldUI.day >= C.worldDays() &&
        (!curCtx.hasMovements || worldUI.minuteOfDay >= 1435)
      ) {
        V.state.selectedTimeIdx = 0;
        worldUI.day = 1;
        worldUI.minuteOfDay = 480;
        const slider = worldEl("timeSlider");
        if (slider) slider.value = "0";
        V.renderAll();
      } else if (curCtx.hasMovements && worldUI.minuteOfDay >= 1435) {
        worldUI.minuteOfDay = 480;
      }

      let quietDwellSec = 0;
      worldUI.lastFrameMs = performance.now();

      const tickFrame = now => {
        if (worldUI.rafId === null) return;
        const dtSec = Math.min(0.15, Math.max(0, (now - worldUI.lastFrameMs) / 1000));
        worldUI.lastFrameMs = now;
        const prof = playbackSpeedProfile();
        const ctx = C.buildWorldContext();

        if (ctx.hasMovements) {
          quietDwellSec = 0;
          const { dayRollMin } = I.computeDayMovementBounds(ctx.dayMovements);
          worldUI.minuteOfDay += dtSec * prof.minPerSec;
          if (worldUI.minuteOfDay >= dayRollMin) {
            if (!advanceToNextDayOrStop(renderIntradayFrameOnly)) {
              worldUI.minuteOfDay = Math.min(1439, dayRollMin);
              renderWorldMap();
              stopPlayback();
              return;
            }
          } else {
            renderIntradayFrameOnly();
          }
        } else {
          // Quiet day: hold briefly so weather/projects remain legible before advancing
          quietDwellSec += dtSec;
          if (quietDwellSec >= prof.quietHold) {
            quietDwellSec = 0;
            if (!advanceToNextDayOrStop(renderWorldMap)) {
              stopPlayback();
              return;
            }
          }
        }
        worldUI.rafId = requestAnimationFrame(tickFrame);
      };
      worldUI.rafId = requestAnimationFrame(tickFrame);
    }

    function isPlaying() {
      return worldUI.timer !== null || worldUI.rafId !== null;
    }

    return { startPlayback, stopPlayback, stepDay, isPlaying };
  }

  V.worldPlayback = { createPlaybackController };
})(window);
