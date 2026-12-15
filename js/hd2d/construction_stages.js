"use strict";

(function (H) {
  const T = H.THREE;
  const { wood, stone, straw, tile } = H.palette;
  const oak = 0xbc8045;
  const sides = [-1, 1];
  const box = H.box;

  H.projectProgress = ({ status, progress, work_done, work_required }) => {
    if (status === "gathering_materials") return 0;
    if (Number.isFinite(progress) && progress >= 0 && progress <= 1) return progress;
    if (Number.isFinite(work_done) && work_done >= 0 && Number.isFinite(work_required) && work_required > 0) {
      return work_done / work_required;
    }
    return null;
  };

  function crate(g, x, z, floor) {
    box(g, oak, 13, 10, 10, x, floor + 5, z);
    for (const s of sides) box(g, wood, 2, 11, 11, x + s * 5, floor + 5, z);
    box(g, straw, 12, 1, 1, x, floor + 5, z + 5).rotation.z = .65;
  }

  function supplies(g) {
    box(g, 0xb88659, 94, 2, 66, 0, 1, 0);
    for (const s of sides) {
      for (const e of sides) box(g, wood, 3, 15, 3, s * 42, 8, e * 28);
      box(g, straw, 84, 1, 1, 0, 12, s * 28);
      box(g, straw, 1, 1, 56, s * 42, 12, 0);
    }
    for (const [y, z] of [[5, 6], [5, 12], [10, 9]]) {
      const log = H.mesh(g, new T.CylinderGeometry(3, 3, 36, 8), new T.MeshStandardMaterial({ color: wood }));
      log.position.set(-18, y, z);
      log.rotation.z = Math.PI / 2;
    }
    for (const [x, y, z] of [[11, 5, -10], [20, 5, -11], [16, 5, -3], [16, 10, -8]]) {
      const rock = H.mesh(g, new T.DodecahedronGeometry(6), new T.MeshStandardMaterial({ color: stone }));
      rock.position.set(x, y, z);
      rock.scale.y = .68;
    }
    crate(g, 25, 13, 2);
  }

  function ladder(g, height) {
    const frame = new T.Group();
    g.add(frame);
    frame.position.set(-21, 1, 28 + height * .28);
    frame.rotation.x = -.28;
    for (const s of sides) box(frame, oak, 2, height, 2, s * 6, height / 2, 0);
    for (let y = 4; y < height; y += 6) box(frame, straw, 12, 2, 2, 0, y, 0);
  }

  function shell(g, finished) {
    const h = finished ? 34 : 16;
    for (const s of sides) {
      box(g, 0xffdb9d, 3, h, 48, s * 36, 5 + h / 2, 0);
      box(g, 0xffdb9d, 28, h, 3, s * 22, 5 + h / 2, 24);
      for (const z of [-26, -13, 0, 13, 26]) {
        box(g, oak, 48, 3, 3, s * 20, 51, z).rotation.z = -s * .5;
      }
      for (let z = -25; z <= (finished ? 25 : -5); z += 10) {
        box(g, tile, 50, 4, 10, s * 21, 54, z).rotation.z = -s * .5;
      }
    }
    box(g, 0xeec489, 72, h, 3, 0, 5 + h / 2, -24);
    box(g, wood, 4, 4, 62, 0, finished ? 66 : 62, 0);
    if (finished) {
      box(g, wood, 16, 34, 3, 0, 22, 24);
      ladder(g, 28);
      crate(g, 22, 32, 0);
    } else {
      for (const x of [-40, 0, 40]) box(g, oak, 2, 48, 2, x, 24, 36);
      for (const y of [16, 32]) box(g, straw, 86, 2, 10, 0, y, 32);
      for (const s of sides) box(g, wood, 48, 2, 2, s * 20, 17, 36).rotation.z = s * .6;
    }
  }

  H.buildConstructionStage = (group, project, progress) => {
    const stage = progress < .25 ? 0 : progress < .55 ? 1 : progress < .9 ? 2 : 3;
    group.userData.constructionStage = stage;
    group.userData.projectId = project.id;
    if (!stage) return supplies(group);
    box(group, stone, 80, 5, 54, 0, 2.5, 0);
    for (const s of sides) {
      for (const e of sides) box(group, wood, 5, 36, 5, s * 36, 23, e * 24);
      box(group, wood, 80, 4, 5, 0, 40, s * 24);
      box(group, wood, 5, 4, 48, s * 36, 40, 0);
    }
    if (stage === 1) {
      ladder(group, 44);
      for (const y of [7, 10, 13]) box(group, oak, 34, 3, 10, 13, y, 12);
    } else shell(group, stage === 3);
  };
})(window.AgentpiaViewer.hd2d);
