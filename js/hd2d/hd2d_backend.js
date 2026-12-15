"use strict";

(function (V) {
  const H = V.hd2d;
  const T = H.THREE;
  const { worldUI, worldEl } = V.worldContext;
  const { worldLayerEnabled: enabled, resolveBoundsBox } = V.worldMapLayout;

  function buildWorld(core, root, ctx, time) {
    const bounds = resolveBoundsBox(ctx.spSnap.coordinate_system.bounds || {});
    core.frame(bounds);
    const features = H.paths(ctx);
    const sample = H.buildTerrain(root, ctx, bounds, features);
    const place = p => H.toWorld(p.x, p.y, sample(p.x, p.y), bounds);
    H.buildPaths(root, ctx, bounds, features, sample, time);
    H.grow(root, ctx.spSnap.layers || {}, place);
    const props = H.buildProps(root, ctx, place, enabled);
    const updatePeople = H.residents(root, core.camera);
    const village = ctx.locs.filter(l => H.positioned(l) && l.active !== false);
    core.center.set(0, 0, 0);
    for (const loc of village) core.center.add(place(loc));
    if (village.length) core.center.divideScalar(village.length);
    core.center.y += 22;
    if (enabled("grid")) {
      const grid = new T.GridHelper(1, 20, 0x665544, 0x998866);
      grid.scale.set(bounds.w, 1, bounds.h);
      grid.position.y = 3;
      root.add(grid);
    }
    const ring = new T.RingGeometry(.94, 1, 48);
    const highlight = H.mesh(root, ring, new T.MeshBasicMaterial({ color: 0xffe77e, side: T.DoubleSide }));
    highlight.rotation.x = -Math.PI / 2;
    highlight.castShadow = false;
    return {
      people: updatePeople,
      glass: props.glass,
      refresh(current) {
        const preview = V.worldAtmosphere?.getPreviewMode();
        const { minute, weather } = H.atmosphere(current, preview);
        this.weather = weather;
        time.daylight.value = core.lighting(minute, props.glass, weather, props.roots);
        core.renderer.shadowMap.needsUpdate = true;
        props.setCutaway(Boolean(worldUI.cutaway));
        updatePeople(current, place, props.roots, enabled);
        const first = updatePeople.anchors.values().next().value;
        const selected = updatePeople.selected();
        core.focus.copy(selected || (village.length ? core.center : first || core.center));
        if (selected) core.focus.y += 12;
        core.viewport(worldUI);
        const loc = worldUI.selectionKind === "location" && props.roots.get(worldUI.selectedLocation);
        highlight.visible = Boolean(loc);
        if (loc) {
          highlight.scale.set(59 * loc.scale.x, 46 * loc.scale.z, 1);
          highlight.position.copy(loc.position);
          highlight.position.y += 3;
        }
      },
    };
  }

  H.createBackend = onFailure => {
    const canvas = document.createElement("canvas");
    const overlay = document.createElement("div");
    const ray = new T.Raycaster();
    const root = new T.Group();
    const time = { value: 0, daylight: { value: 1 } };
    const selectable = [];
    let core;
    let frame;
    let yieldTimer;
    let last = 0;
    let snapshot;
    let filters;
    let previousSelection = V.state.selectedAgentName;
    let world;
    const tab = worldEl("worldMapTab");
    const speech = H.speechOverlay(overlay);
    const observer = new MutationObserver(schedule);
    let hud;
    let post;
    let weather;

    function visible() {
      return !document.hidden && tab.classList.contains("active") && canvas.clientWidth > 0;
    }

    function schedule(delayMs = 0) {
      if (!core || !world || !visible()) {
        cancelAnimationFrame(frame);
        clearTimeout(yieldTimer);
        frame = yieldTimer = undefined;
        last = 0;
        hud?.stop();
      } else if (frame === undefined && yieldTimer === undefined) {
        if (delayMs > 0) {
          yieldTimer = setTimeout(() => {
            yieldTimer = undefined;
            if (core && world && visible() && frame === undefined) frame = requestAnimationFrame(tick);
          }, delayMs);
        } else {
          frame = requestAnimationFrame(tick);
        }
      }
    }

    function lost(event) {
      event.preventDefault();
      onFailure(new Error("WebGL context lost"));
    }

    function tick(now) {
      frame = undefined;
      if (!core || !visible()) return;
      try {
        const ms = last ? now - last : 16;
        const dt = Math.min(.1, ms / 1000);
        last = now;
        time.value = now / 1000;
        hud.step(dt);
        const yaw = core.yaw;
        if (worldUI.follow && world.people.selected()) {
          core.focus.copy(world.people.selected());
          core.focus.y += 12;
        }
        core.viewport(worldUI, dt);
        const changed = world.people.tick(time.value);
        if (changed || Math.abs(core.yaw - yaw) > .002) core.renderer.shadowMap.needsUpdate = true;
        const t0 = performance.now();
        core.skyFx.tick(time.value, core, dt);
        weather(core, world.weather, time.value);
        post.draw(core, ms);
        speech.draw(core.camera, world.people.anchors);
        const drawMs = performance.now() - t0;
        schedule(drawMs > 80 ? 50 : 0);
      } catch (error) {
        onFailure(error);
      }
    }

    return {
      mount(host) {
        canvas.id = "worldMapCanvas";
        canvas.setAttribute("aria-label", "HD-2D 世界座標マップ");
        overlay.id = "worldHdOverlay";
        host.append(canvas, overlay);
        core = new H.SceneCore(canvas);
        canvas.addEventListener("webglcontextlost", lost);
        core.scene.add(root);
        post = new H.PostFx(core.renderer);
        weather = H.weatherFx(core.scene);
        hud = H.cameraHud(host, V.worldRenderMode);
        observer.observe(tab, { attributes: true, attributeFilter: ["class", "hidden"] });
        document.addEventListener("visibilitychange", schedule);
        this.resize(host.clientWidth, host.clientHeight);
      },
      render(ctx) {
        const key = ["public", "private", "grid"].map(enabled).join();
        if (snapshot !== ctx.spSnap || filters !== key) {
          H.clear(root);
          world?.glass.dispose();
          world = buildWorld(core, root, ctx, time);
          snapshot = ctx.spSnap;
          filters = key;
          const note = worldEl("artLayerNote");
          if (note) note.textContent = "記録された地形・施設・住民位置を立体表示。高低差と外観は表示用です。";
        }
        const selected = worldUI.selectionKind === "agent" ? V.state.selectedAgentName : null;
        if (selected && selected !== previousSelection) V.worldRenderMode.preset("character");
        previousSelection = selected;
        world.refresh(ctx);
        selectable.length = 0;
        root.traverseVisible(node => {
          if (node.userData.pickTarget) selectable.push(node);
        });
        speech.refresh(ctx, world.people.anchors);
        hud.sync();
        schedule();
      },
      updateViewport(vp) {
        core.viewport(vp);
        hud.sync();
      },
      panDelta: (dx, dy) => core.panDelta(dx, dy),
      resize(w, h) {
        core.resize(w, h);
        if (w && h && post.targets.length) post.resize(false);
        schedule();
      },
      pick(pointer) {
        const rect = canvas.getBoundingClientRect();
        const x = 2 * (pointer.clientX - rect.left) / rect.width - 1;
        const y = 1 - 2 * (pointer.clientY - rect.top) / rect.height;
        ray.setFromCamera({ x, y }, core.camera);
        const hits = ray.intersectObjects(selectable, false);
        const targets = hits.map(hit => hit.object.userData.pickTarget).filter(Boolean);
        return targets.find(t => t.kind === "agent") || targets[0] || null;
      },
      getDebugState() {
        return {
          mode: "hd2d", cutaway: Boolean(worldUI.cutaway), camPreset: worldUI.camPreset, follow: worldUI.follow,
          activeResidentCount: world?.people.anchors.size || 0, postFxEnabled: post?.enabled ?? false,
          running: frame !== undefined || yieldTimer !== undefined,
        };
      },
      dispose() {
        observer.disconnect();
        document.removeEventListener("visibilitychange", schedule);
        hud?.dispose();
        post?.dispose();
        cancelAnimationFrame(frame);
        clearTimeout(yieldTimer);
        frame = yieldTimer = undefined;
        canvas.removeEventListener("webglcontextlost", lost);
        world?.glass.dispose();
        core?.dispose();
        core = null;
        canvas.remove();
        overlay.remove();
      },
    };
  };
})(window.AgentpiaViewer);
