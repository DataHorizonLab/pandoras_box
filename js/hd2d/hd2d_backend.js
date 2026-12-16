"use strict";

(function (V) {
  const H = V.hd2d;
  const T = H.THREE;
  const { worldUI, worldEl } = V.worldContext;
  const { worldLayerEnabled: enabled, resolveBoundsBox } = V.worldMapLayout;

  function buildWorld(core, root, ctx, time) {
    const spatial = V.state.bundle?.spatial;
    const bounds = resolveBoundsBox(spatial?.coordinate_system?.bounds || ctx.spSnap.coordinate_system.bounds || {});
    const regions = spatial?.biome_regions?.regions || [];
    const chunks = H.largeWorld(bounds) ? new H.ChunkManager(bounds, regions) : null;
    core.frame(bounds);
    const features = H.paths(ctx);
    const sample = H.buildTerrain(root, ctx, bounds, features, chunks);
    core.groundAt = chunks ? (x, z) => sample(x + bounds.minX + bounds.w / 2, z + bounds.minY + bounds.h / 2) : null;
    const place = p => H.toWorld(p.x, p.y, sample(p.x, p.y), bounds);
    H.buildPaths(root, ctx, bounds, features, sample, time);
    if (chunks) H.chunkFlora(chunks, ctx, features, place);
    else H.grow(root, ctx, bounds, features, place);
    const props = H.buildProps(root, ctx, place, enabled);
    const wildlife = H.wildlifeFx ? H.wildlifeFx(root, ctx, bounds, features, sample) : { count: 0, tick() {} };
    const updatePeople = H.residents(root, core.camera, features);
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
      bounds, regions, features, sample, chunks, wildlife,
      vision: H.visionFx(root, bounds, sample),
      people: updatePeople,
      glass: props.glass,
      climate() {
        this.focusClimate = H.focusClimate(core.target, bounds, regions, this.localClimate);
        const weather = this.focusClimate?.weather || this.defaultWeather;
        if (weather === this.weather) return;
        this.weather = weather;
        time.daylight.value = core.lighting(this.minute, props.glass, weather, props.roots);
      },
      refresh(current) {
        this.context = current;
        const preview = V.worldAtmosphere?.getPreviewMode();
        this.localClimate = H.weatherOverride(preview) ? null : current.spSnap.environment?.biome_climate;
        const { minute, weather } = H.atmosphere(current, preview);
        this.globalEnv = H.weatherOverride(preview) ? { weather } : current.environment || current.spSnap.environment;
        this.minute = minute;
        this.defaultWeather = weather;
        this.weather = null;
        props.setCutaway(Boolean(worldUI.cutaway));
        updatePeople(current, place, props.roots, enabled);
        const first = updatePeople.anchors.values().next().value;
        const selected = updatePeople.selected();
        core.focus.copy(selected || (village.length ? core.center : first || core.center));
        if (selected) core.focus.y += 12;
        core.viewport(worldUI);
        this.climate();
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
    let drawMs = 16;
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

    let manual = false;
    function quality(light) {
      if (light) post.dispose();
      else if (!post.enabled) post = new H.PostFx(core.renderer);
      core.quality(light);
      hud.quality(light);
    }

    function updateVision() {
      if (!world) return;
      const name = worldUI.selectionKind === "agent" ? V.state.selectedAgentName : null;
      world.view = world.vision.update(worldUI.visionOverlay, world.context, name, world.people.feet);
      hud.sync(world.view);
    }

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
        const t0 = performance.now();
        const ms = last ? now - last : 16;
        const dt = Math.min(.1, ms / 1000);
        last = now;
        time.value = now / 1000;
        hud.step(dt);
        if (worldUI.follow && world.people.selected()) {
          core.focus.copy(world.people.selected());
          core.focus.y += 12;
        }
        core.viewport(worldUI, dt);
        world.chunks?.update(core.camera);
        world.climate();
        H.windFx.update(dt, world.focusClimate, world.globalEnv);
        world.people.tick(time.value);
        world.wildlife?.tick(time.value, core.camera);
        const high = post.enabled;
        core.skyFx.tick(time.value, core, dt);
        weather(core, world.weather, time.value, dt);
        post.draw(core, drawMs);
        if (high && !post.enabled) quality(true);
        hud.map.draw();
        speech.draw(core.camera, world.people.anchors);
        drawMs = performance.now() - t0;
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
        hud = H.cameraHud(host, V.worldRenderMode, updateVision, () => {
          manual = true;
          quality(post.enabled);
        });
        observer.observe(tab, { attributes: true, attributeFilter: ["class", "hidden"] });
        document.addEventListener("visibilitychange", schedule);
        this.resize(host.clientWidth, host.clientHeight);
      },
      render(ctx) {
        const key = ["public", "private", "grid"].map(enabled).join();
        if (snapshot !== ctx.spSnap || filters !== key) {
          world?.vision.dispose();
          H.clear(root);
          world?.glass.dispose();
          world = buildWorld(core, root, ctx, time);
          hud.map.bind(core, world);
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
        updateVision();
        schedule();
      },
      updateViewport(vp) {
        core.viewport(vp);
        hud.sync(world?.view);
      },
      panDelta: (dx, dy) => core.panDelta(dx, dy),
      resize(w, h) {
        core.resize(w, h);
        quality(!post.enabled || (!manual && (w || window.innerWidth) <= 768));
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
          perfMode: post?.enabled ? "high" : "light",
          visionOverlay: Boolean(worldUI.visionOverlay),
          windStrength: H.windFx.uniforms.uWindStrength.value, windMps: H.windFx.mps,
          mode: "hd2d", cutaway: Boolean(worldUI.cutaway), camPreset: worldUI.camPreset, follow: worldUI.follow,
          activeResidentCount: world?.people.anchors.size || 0, activeWildlifeCount: world?.wildlife?.count || 0,
          postFxEnabled: post?.enabled ?? false,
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
        world?.vision.dispose();
        core?.dispose();
        core = null;
        canvas.remove();
        overlay.remove();
      },
    };
  };
})(window.AgentpiaViewer);
