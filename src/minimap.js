export function createMinimap(canvas, city) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const scale = 0.85; // pixels per world meter

  function render(playerPos, playerRotY, vehicles, npcs) {
    ctx.clearRect(0, 0, w, h);

    // Background (Victoria Harbour tint on north)
    ctx.fillStyle = '#0d1322';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2, h / 2);

    const toMapX = (wx) => (wx - playerPos.x) * scale;
    const toMapY = (wz) => (wz - playerPos.z) * scale;

    // Harbour water
    const harbourY = toMapY(-136);
    if (harbourY > -h) {
      ctx.fillStyle = '#092b48';
      ctx.fillRect(-w, -h, w * 2, harbourY + h);
    }

    // Roads
    ctx.fillStyle = '#252b3d';
    for (const rx of city.roadCentersX) {
      const mx = toMapX(rx);
      ctx.fillRect(mx - (city.roadWidth * scale) / 2, -h, city.roadWidth * scale, h * 2);
    }
    for (const rz of city.roadCentersZ) {
      const my = toMapY(rz);
      ctx.fillRect(-w, my - (city.roadWidth * scale) / 2, w * 2, city.roadWidth * scale);
    }

    // Buildings
    ctx.fillStyle = '#3d4760';
    for (const b of city.buildingsForMinimap) {
      const bx = toMapX(b.x - b.w / 2);
      const by = toMapY(b.z - b.d / 2);
      ctx.fillRect(bx, by, b.w * scale, b.d * scale);
    }

    // Vehicles (cyan / gold dots)
    for (const v of vehicles) {
      const vx = toMapX(v.mesh.position.x);
      const vy = toMapY(v.mesh.position.z);
      ctx.fillStyle = v.type === 'taxi' ? '#ffd166' : '#00f0ff';
      ctx.fillRect(vx - 2.5, vy - 2.5, 5, 5);
    }

    // NPCs (red = hostile/police, green = civilian)
    for (const n of npcs) {
      if (n.knockedOut) continue;
      const nx = toMapX(n.rig.root.position.x);
      const ny = toMapY(n.rig.root.position.z);
      ctx.fillStyle = n.hostile ? '#ff2a85' : '#5ef38c';
      ctx.beginPath();
      ctx.arc(nx, ny, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player arrow at center
    ctx.save();
    // Convert Three.js Y-rotation (0 = +Z) to canvas rotation (0 = up/-Y)
    ctx.rotate(-playerRotY + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ff2a85';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  return { render };
}
