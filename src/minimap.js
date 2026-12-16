export function createMinimap(canvas, city) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const scale = 0.72;

  const mapMinX = -500;
  const mapMaxX = 460;
  const mapMinZ = 60;
  const mapMaxZ = 760;
  const offW = Math.ceil((mapMaxX - mapMinX) * scale);
  const offH = Math.ceil((mapMaxZ - mapMinZ) * scale);
  const offCanvas = document.createElement('canvas');
  offCanvas.width = offW;
  offCanvas.height = offH;
  const octx = offCanvas.getContext('2d');

  octx.fillStyle = '#142419';
  octx.fillRect(0, 0, offW, offH);

  const ox = (wx) => (wx - mapMinX) * scale;
  const oz = (wz) => (wz - mapMinZ) * scale;

  // Real Parks
  octx.fillStyle = '#1e462b';
  for (const ring of city.parkPolygons || []) {
    if (ring.length < 3) continue;
    octx.beginPath();
    octx.moveTo(ox(ring[0][0]), oz(ring[0][1]));
    for (let i = 1; i < ring.length; i++) octx.lineTo(ox(ring[i][0]), oz(ring[i][1]));
    octx.closePath();
    octx.fill();
  }

  // Walkable Hillside Trails
  octx.strokeStyle = '#6f6045';
  octx.lineCap = 'round';
  octx.lineJoin = 'round';
  octx.lineWidth = Math.max(2, 3.2 * scale);
  for (const tr of city.trailPolygons || []) {
    if (tr.length < 2) continue;
    octx.beginPath();
    octx.moveTo(ox(tr[0][0]), oz(tr[0][1]));
    for (let i = 1; i < tr.length; i++) octx.lineTo(ox(tr[i][0]), oz(tr[i][1]));
    octx.stroke();
  }

  // Real Road Polylines
  octx.strokeStyle = '#2d3748';
  for (const r of city.roadSegments || []) {
    if (r.pts.length < 2) continue;
    octx.lineWidth = Math.max(3, r.width * scale);
    octx.beginPath();
    octx.moveTo(ox(r.pts[0][0]), oz(r.pts[0][1]));
    for (let i = 1; i < r.pts.length; i++) octx.lineTo(ox(r.pts[i][0]), oz(r.pts[i][1]));
    octx.stroke();
  }

  // Shue Yan & Braemar Hill Building Footprints
  octx.fillStyle = '#53627d';
  for (const b of city.buildingsForMinimap) {
    const ring = b.ring;
    if (!ring || ring.length < 3) continue;
    octx.beginPath();
    octx.moveTo(ox(ring[0][0]), oz(ring[0][1]));
    for (let i = 1; i < ring.length; i++) octx.lineTo(ox(ring[i][0]), oz(ring[i][1]));
    octx.closePath();
    octx.fill();
  }

  function render(playerPos, playerRotY, vehicles, npcs) {
    ctx.fillStyle = '#142419';
    ctx.fillRect(0, 0, w, h);

    const sx = ox(playerPos.x) - w / 2;
    const sy = oz(playerPos.z) - h / 2;
    ctx.drawImage(offCanvas, sx, sy, w, h, 0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2, h / 2);

    const toMapX = (wx) => (wx - playerPos.x) * scale;
    const toMapY = (wz) => (wz - playerPos.z) * scale;

    for (const v of vehicles) {
      const vx = toMapX(v.mesh.position.x);
      const vy = toMapY(v.mesh.position.z);
      ctx.fillStyle = v.type === 'taxi' ? '#ffd166' : '#00f0ff';
      ctx.fillRect(vx - 2.5, vy - 2.5, 5, 5);
    }

    for (const n of npcs) {
      if (n.knockedOut) continue;
      const nx = toMapX(n.rig.root.position.x);
      const ny = toMapY(n.rig.root.position.z);
      ctx.fillStyle = n.hostile ? '#ff2a85' : '#5ef38c';
      ctx.beginPath();
      ctx.arc(nx, ny, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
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
