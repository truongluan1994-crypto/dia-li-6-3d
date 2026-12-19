// Mô hình 3D động cho các hình trong SGK Địa lí 6 (Kết nối tri thức).
// Quy ước khung toạ độ của ảnh trong sách: x sang phải, y lên trên (theo trang sách), z hướng ra khỏi trang.
// Chiều rộng ảnh = 1 đơn vị.
// mode 'stand': mô hình dựng theo khung của ảnh (y = phía trên của hình), nổi lên khỏi trang một đoạn "lift".
// mode 'flat' : mô hình dựng với y = hướng ra khỏi trang (nằm trên mặt sách).
import * as THREE from 'three';

const D = Math.PI / 180;
const TL = new THREE.TextureLoader();
const texCache = {};
function tex(url, srgb) {
  const k = url + (srgb ? 's' : 'l');
  if (!texCache[k]) {
    const t = TL.load(url);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texCache[k] = t;
  }
  return texCache[k];
}
const EARTH = 'assets/earth.jpg';

/* ---------- tiện ích ---------- */
function makeLabelCanvas(text, o) {
  const lines = String(text).split('\n');
  const fs = 44, pad = 18, lh = fs * 1.28;
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = `600 ${fs}px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
  g.font = font;
  const w = Math.ceil(Math.max(...lines.map(l => g.measureText(l).width))) + pad * 2;
  const h = Math.ceil(lines.length * lh + pad);
  c.width = w; c.height = h;
  g.font = font;
  if (o.bg) {
    g.fillStyle = o.bg;
    if (g.roundRect) { g.beginPath(); g.roundRect(0, 0, w, h, 16); g.fill(); } else g.fillRect(0, 0, w, h);
  }
  g.fillStyle = o.color;
  g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, pad, pad / 2 + lh * (i + 0.5)));
  return { c, w, h, lh };
}
export function label(text, o = {}) {
  o = { size: 0.032, color: '#ffffff', bg: 'rgba(12,22,44,0.78)', ...o };
  const m = new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, transparent: true });
  const s = new THREE.Sprite(m);
  s.renderOrder = 999;
  s.center.set(o.cx ?? 0.5, o.cy ?? 0.5);
  s.set = (txt) => {
    if (txt === s._t) return;
    s._t = txt;
    const { c, w, h, lh } = makeLabelCanvas(txt, o);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearFilter;
    if (m.map) m.map.dispose();
    m.map = t; m.needsUpdate = true;
    s.scale.set(o.size * w / lh, o.size * h / lh, 1);
  };
  s.set(text);
  return s;
}
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
// vĩ độ, kinh độ (độ, kinh độ đông dương) -> vị trí trên mặt cầu (trục Bắc-Nam là trục y)
function ll(lat, lon, r) {
  const a = lat * D, b = lon * D;
  return v3(r * Math.cos(a) * Math.cos(b), r * Math.sin(a), -r * Math.cos(a) * Math.sin(b));
}
function basic(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, side: THREE.DoubleSide });
}
function ring(r, tube, color, opacity = 1, y = 0) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 96), basic(color, opacity));
  m.rotation.x = Math.PI / 2; m.position.y = y;
  return m;
}
function latRing(lat, R, tube, color, opacity = 1) {
  return ring(R * Math.cos(lat * D), tube, color, opacity, R * Math.sin(lat * D));
}
function tube(pts, r, color, opacity = 1, closed = false) {
  const curve = new THREE.CatmullRomCurve3(pts, closed);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(16, pts.length * 2), r, 6, closed), basic(color, opacity));
}
function meridian(lon, R, r, color, opacity = 1) {
  const pts = []; for (let la = -90; la <= 90; la += 5) pts.push(ll(la, lon, R));
  return tube(pts, r, color, opacity);
}
function cone(color, r = 0.012, h = 0.03) {
  const g = new THREE.ConeGeometry(r, h, 16); g.translate(0, h / 2, 0);
  return new THREE.Mesh(g, basic(color));
}
// mũi tên thẳng từ a tới b
function arrow(a, b, color, r = 0.004, head = 0.022) {
  const g = new THREE.Group();
  const dir = b.clone().sub(a); const len = dir.length(); dir.normalize();
  const shaftLen = Math.max(0.001, len - head);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, shaftLen, 8), basic(color));
  cyl.position.y = shaftLen / 2;
  const c = cone(color, r * 2.8, head); c.position.y = shaftLen;
  g.add(cyl, c);
  g.position.copy(a);
  g.quaternion.setFromUnitVectors(v3(0, 1, 0), dir);
  return g;
}
// đường cong + mũi tên ở cuối
function curveArrow(pts, r, color, head = 0.025) {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(pts);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 64, r, 6), basic(color)));
  const c = cone(color, r * 2.8, head);
  c.position.copy(curve.getPoint(1));
  c.quaternion.setFromUnitVectors(v3(0, 1, 0), curve.getTangent(1));
  g.add(c);
  return g;
}
function dashed(pts, color, dash = 0.012) {
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const l = new THREE.Line(geo, new THREE.LineDashedMaterial({ color, dashSize: dash, gapSize: dash * 0.7 }));
  l.computeLineDistances();
  return l;
}
function lights(root, k = 1) {
  root.add(new THREE.HemisphereLight(0xffffff, 0x404858, 1.5 * k));
  const d = new THREE.DirectionalLight(0xffffff, 1.6 * k);
  d.position.set(0.6, 1.2, 1.4);
  root.add(d, d.target);
}
function glowSprite(color = '255,190,60', size = 0.3) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${color},0.9)`); gr.addColorStop(0.35, `rgba(${color},0.35)`); gr.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.set(size, size, 1);
  return s;
}
function sun(r = 0.05) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 32, 24), new THREE.MeshBasicMaterial({ color: 0xffb020 })));
  g.add(glowSprite('255,180,40', r * 6));
  return g;
}
function bandTexture(colors) {
  const c = document.createElement('canvas'); c.width = 8; c.height = 128;
  const g = c.getContext('2d');
  const n = colors.length;
  for (let i = 0; i < 128; i++) { g.fillStyle = colors[Math.floor((i / 128) * n * 3) % n]; g.fillRect(0, i, 8, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// vật liệu Trái Đất có ngày - đêm theo hướng Mặt Trời (sunDir: hướng trong toạ độ thế giới)
function earthShaded() {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: tex(EARTH, false) }, sunDir: { value: v3(1, 0, 0) } },
    vertexShader: 'varying vec2 vUv;varying vec3 vN;void main(){vUv=uv;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'uniform sampler2D map;uniform vec3 sunDir;varying vec2 vUv;varying vec3 vN;void main(){vec3 c=texture2D(map,vUv).rgb;float l=smoothstep(-0.05,0.09,dot(normalize(vN),normalize(sunDir)));vec3 night=c*vec3(0.16,0.18,0.34)+vec3(0.02,0.02,0.06);vec3 day=min(c*1.45+vec3(0.03,0.07,0.14),1.0);gl_FragColor=vec4(mix(night,day,l),1.0);}',
  });
}
function earthLit(r) {
  return new THREE.Mesh(new THREE.SphereGeometry(r, 64, 48), new THREE.MeshStandardMaterial({ map: tex(EARTH, true), emissive: 0xffffff, emissiveMap: tex(EARTH, true), emissiveIntensity: 0.55, roughness: 0.9 }));
}
// ẩn nhãn khi nó nằm ở mặt sau quả cầu
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
function fadeBack(labels, center, cam) {
  center.getWorldPosition(_a);
  cam.getWorldPosition(_b); _b.sub(_a).normalize();
  for (const s of labels) {
    s.getWorldPosition(_c); _c.sub(_a).normalize();
    const d = _c.dot(_b);
    s.material.opacity = THREE.MathUtils.clamp((d + 0.05) * 5, 0, 1);
    s.visible = s.material.opacity > 0.02;
  }
}
// gắn thông tin hiện ra khi chạm vào vật thể
function hot(obj, title, text) { obj.userData.hot = { title, text }; return obj; }
function setSun(mat, localDir, root) {
  mat.uniforms.sunDir.value.copy(localDir).transformDirection(root.matrixWorld);
}

/* ---------- 9 mô hình ---------- */
export const MODELS = [
  {
    page: 102, fig: 2, mode: 'stand', lift: 0.34,
    title: 'Các đường kinh tuyến, vĩ tuyến trên quả Địa Cầu',
    info: 'Kinh tuyến là nửa đường tròn nối hai cực. Vĩ tuyến là vòng tròn vuông góc với kinh tuyến. Kinh tuyến gốc (0°) đi qua Grin-uých, vĩ tuyến gốc là Xích đạo (0°).',
    build() {
      const root = new THREE.Group(); lights(root, 1.1);
      const R = 0.3;
      const spin = new THREE.Group(); root.add(spin);
      spin.add(hot(earthLit(R), 'Quả Địa Cầu', 'Quả Địa Cầu là mô hình thu nhỏ của Trái Đất. Nhờ hệ thống kinh tuyến, vĩ tuyến, ta xác định được vị trí mọi điểm: toạ độ địa lí của một điểm gồm kinh độ và vĩ độ của điểm đó.'));
      for (let la = -80; la <= 80; la += 20) if (la) spin.add(latRing(la, R * 1.004, 0.0018, 0xffffff, 0.75));
      for (let lo = 20; lo < 360; lo += 20) if (lo !== 180) spin.add(meridian(lo, R * 1.004, 0.0018, 0xffffff, 0.75));
      spin.add(hot(latRing(0, R * 1.006, 0.012, 0xff3030), 'Xích đạo (vĩ tuyến gốc, 0°)', 'Xích đạo là vĩ tuyến dài nhất, khoảng 40 000 km. Xích đạo chia Trái Đất thành bán cầu Bắc và bán cầu Nam. Các vĩ tuyến càng gần cực càng ngắn.'));
      spin.add(hot(meridian(0, R * 1.006, 0.012, 0xff3030), 'Kinh tuyến gốc (0°)', 'Kinh tuyến gốc đi qua đài thiên văn Grin-uých (ngoại ô Luân Đôn, nước Anh). Kinh tuyến gốc cùng kinh tuyến 180° chia quả Địa Cầu thành bán cầu Đông và bán cầu Tây. Mọi kinh tuyến đều dài bằng nhau.'));
      spin.add(meridian(180, R * 1.006, 0.0045, 0xffa020));
      const L = (t, la, lo, col) => { const s = label(t, { color: col || '#fff', size: 0.028 }); s.position.copy(ll(la, lo, R * 1.1)); spin.add(s); return s; };
      const tags = [
        hot(L('Kinh tuyến gốc (0°)', 30, 0, '#ff8a80'), 'Kinh tuyến gốc (0°)', 'Kinh tuyến gốc đi qua đài thiên văn Grin-uých (ngoại ô Luân Đôn, nước Anh). Kinh tuyến gốc cùng kinh tuyến 180° chia quả Địa Cầu thành bán cầu Đông và bán cầu Tây. Mọi kinh tuyến đều dài bằng nhau.'),
        hot(L('Xích đạo – Vĩ tuyến gốc (0°)', -6, -28, '#ff8a80'), 'Xích đạo (vĩ tuyến gốc, 0°)', 'Xích đạo là vĩ tuyến dài nhất, khoảng 40 000 km. Xích đạo chia Trái Đất thành bán cầu Bắc và bán cầu Nam. Các vĩ tuyến càng gần cực càng ngắn.'),
        L('Kinh tuyến 180°', 30, 180, '#ffd180'),
        L('Kinh tuyến đông', -30, 60),
        L('Kinh tuyến tây', -30, -60),
        L('Vĩ tuyến bắc', 45, -40),
        L('Vĩ tuyến nam', -50, 25),
      ];
      root.add(tube([v3(0, -R * 1.25, 0), v3(0, R * 1.25, 0)], 0.003, 0xdddddd));
      const n = label('Cực Bắc', { size: 0.03 }); n.position.set(0, R * 1.32, 0);
      const s = label('Cực Nam', { size: 0.03 }); s.position.set(0, -R * 1.32, 0);
      root.add(n, s);
      return {
        root,
        update(t, dt, cam) {
          spin.rotation.y = -Math.PI / 2 + 0.95 * Math.sin(t * 0.35);
          fadeBack(tags, root, cam);
        },
      };
    },
  },
  {
    page: 116, fig: 1, mode: 'flat',
    title: 'Các hành tinh trong hệ Mặt Trời',
    info: 'Mặt Trời ở trung tâm, tám hành tinh chuyển động quanh Mặt Trời và tự quay quanh mình. Trái Đất là hành tinh thứ ba tính từ Mặt Trời, khoảng cách này giúp Trái Đất nhận lượng nhiệt và ánh sáng phù hợp cho sự sống.',
    build() {
      const root = new THREE.Group();
      root.add(new THREE.AmbientLight(0xffffff, 0.55));
      const sys = new THREE.Group(); sys.position.y = 0.07; root.add(sys);
      const pl = new THREE.PointLight(0xffffff, 2.6, 0, 0); sys.add(pl);
      sys.add(hot(sun(0.055), 'Mặt Trời', 'Mặt Trời là một ngôi sao, tự phát ra ánh sáng và nhiệt. Nhiệt độ bề mặt khoảng 5 500°C. Mặt Trời chiếm hơn 99% khối lượng của cả hệ Mặt Trời.'));
      const sl = label('Mặt Trời', { size: 0.026, color: '#ffd54f' }); sl.position.set(0, 0.085, 0); sys.add(sl);
      const FACT = {
        'Thủy tinh': 'Hành tinh gần Mặt Trời nhất và nhỏ nhất. Không có vệ tinh. Một vòng quanh Mặt Trời mất khoảng 88 ngày.',
        'Kim tinh': 'Hành tinh nóng nhất (bề mặt khoảng 460°C) do lớp khí dày giữ nhiệt. Thường được gọi là sao Hôm, sao Mai vì rất sáng trên bầu trời.',
        'Trái Đất': 'Hành tinh thứ ba tính từ Mặt Trời, cách Mặt Trời khoảng 150 triệu km. Đây là hành tinh duy nhất đã biết có sự sống. Có một vệ tinh là Mặt Trăng.',
        'Hỏa tinh': 'Được gọi là "Hành tinh Đỏ" vì bề mặt phủ đất đá chứa nhiều sắt bị gỉ. Một vòng quanh Mặt Trời mất khoảng 687 ngày.',
        'Mộc tinh': 'Hành tinh lớn nhất trong hệ Mặt Trời, chủ yếu là khí. Có một cơn bão khổng lồ gọi là Vết Đỏ Lớn. Một vòng quanh Mặt Trời mất khoảng 12 năm.',
        'Thổ tinh': 'Nổi bật với hệ vành đai rộng, tạo bởi băng và đá. Một vòng quanh Mặt Trời mất khoảng 29,5 năm.',
        'Thiên Vương tinh': 'Trục quay nghiêng gần như nằm ngang nên hành tinh như đang "lăn" trên quỹ đạo. Một vòng quanh Mặt Trời mất khoảng 84 năm.',
        'Hải Vương tinh': 'Hành tinh xa Mặt Trời nhất, có những cơn gió rất mạnh. Một vòng quanh Mặt Trời mất khoảng 165 năm.',
      };
      const P = [
        ['Thủy tinh', 0.10, 0.011, 0xb5aa9c],
        ['Kim tinh', 0.135, 0.017, 0xe6c07a],
        ['Trái Đất', 0.175, 0.019, 'earth'],
        ['Hỏa tinh', 0.215, 0.014, 0xd2603a],
        ['Mộc tinh', 0.30, 0.04, ['#d9b38c', '#b98a5f', '#efdcc0', '#c79b6e']],
        ['Thổ tinh', 0.375, 0.033, ['#e9d6a2', '#cdb37a', '#f2e6c4']],
        ['Thiên Vương tinh', 0.44, 0.025, 0x8fd8e0],
        ['Hải Vương tinh', 0.5, 0.024, 0x3d68d8],
      ];
      const planets = P.map(([name, d, r, col], i) => {
        sys.add(ring(d, 0.0012, 0xffffff, 0.35));
        const piv = new THREE.Group(); sys.add(piv);
        let mat;
        if (col === 'earth') mat = new THREE.MeshStandardMaterial({ map: tex(EARTH, true), roughness: 0.9 });
        else if (Array.isArray(col)) mat = new THREE.MeshStandardMaterial({ map: bandTexture(col), roughness: 0.9 });
        else mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 });
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 24), mat);
        hot(m, name, FACT[name]);
        const hit = new THREE.Mesh(new THREE.SphereGeometry(Math.max(r, 0.028), 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hot(hit, name, FACT[name]); m.add(hit);
        m.position.x = d; piv.add(m);
        if (name === 'Thổ tinh') {
          const rg = new THREE.Mesh(new THREE.RingGeometry(r * 1.3, r * 2.1, 48), basic(0xd9c48f, 0.75));
          rg.rotation.x = -Math.PI / 2 + 0.45; m.add(rg);
        }
        const lb = label(name, { size: name === 'Trái Đất' ? 0.026 : 0.021, color: name === 'Trái Đất' ? '#80d8ff' : '#fff' });
        lb.position.set(d, r + 0.022, 0); piv.add(hot(lb, name, FACT[name]));
        if (name === 'Trái Đất') { const hl = ring(r * 1.7, 0.0018, 0x80d8ff, 0.9); hl.position.x = d; piv.add(hl); m.userData.hl = hl; }
        piv.rotation.y = i * 1.7;
        return { piv, m, w: 0.9 * Math.pow(0.175 / d, 1.5) };
      });
      // vành đai tiểu hành tinh
      const N = 700, pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) { const a = Math.random() * Math.PI * 2, rr = 0.245 + Math.random() * 0.03; pos[i * 3] = Math.cos(a) * rr; pos[i * 3 + 1] = (Math.random() - 0.5) * 0.008; pos[i * 3 + 2] = Math.sin(a) * rr; }
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const belt = new THREE.Points(bg, new THREE.PointsMaterial({ color: 0xbbb4a8, size: 0.0035 }));
      sys.add(belt);
      const bl = label('Vành đai tiểu hành tinh', { size: 0.018, color: '#ddd' }); bl.position.set(0, 0.012, 0.26); sys.add(bl);
      return {
        root,
        update(t, dt) {
          for (const p of planets) {
            p.piv.rotation.y += p.w * dt * 0.6; p.m.rotation.y += dt * 1.5;
            if (p.m.userData.hl) p.m.userData.hl.scale.setScalar(1 + 0.15 * Math.sin(t * 4));
          }
          belt.rotation.y += dt * 0.05;
        },
      };
    },
  },
  {
    page: 118, fig: 1, mode: 'stand', lift: 0.34,
    title: 'Chuyển động tự quay quanh trục của Trái Đất',
    info: 'Trái Đất tự quay quanh trục theo hướng từ Tây sang Đông, hết một vòng trong 24 giờ (chính xác 23 giờ 56 phút 4 giây). Trục Trái Đất luôn nghiêng một góc 66°33′ so với mặt phẳng quỹ đạo.',
    build() {
      const root = new THREE.Group();
      const R = 0.26;
      const sunL = v3(1, 0.1, -0.15).normalize();
      root.rotation.x = 0.4;
      const tilt = new THREE.Group(); tilt.rotation.z = -23.45 * D; root.add(tilt);
      const spin = new THREE.Group(); tilt.add(spin);
      const mat = earthShaded();
      spin.add(hot(new THREE.Mesh(new THREE.SphereGeometry(R, 64, 48), mat), 'Hệ quả của sự tự quay', 'Vì Trái Đất hình cầu và tự quay, nên có ngày và đêm luân phiên nhau. Các địa điểm ở kinh độ khác nhau có giờ khác nhau: Trái Đất được chia thành 24 khu vực giờ, Việt Nam thuộc khu vực giờ số 7. Ngoài ra, vật chuyển động trên bề mặt bị lệch hướng.'));
      tilt.add(latRing(0, R * 1.006, 0.004, 0xff3b30));
      tilt.add(hot(tube([v3(0, -R * 1.35, 0), v3(0, R * 1.35, 0)], 0.009, 0xffffff), 'Trục Trái Đất', 'Trục Trái Đất là đường tưởng tượng nối cực Bắc và cực Nam. Khi tự quay, trục luôn nghiêng một góc 66°33′ so với mặt phẳng quỹ đạo. Trái Đất quay một vòng quanh trục hết 23 giờ 56 phút 4 giây, quy ước là 24 giờ.'));
      const pts = []; for (let a = Math.PI + 0.35; a >= 0.25; a -= 0.05) pts.push(v3(R * 1.16 * Math.cos(a), 0, R * 1.16 * Math.sin(a)));
      tilt.add(curveArrow(pts, 0.007, 0xe53935, 0.04));
      const add = (t, x, y, z, o) => { const s = label(t, o); s.position.set(x, y, z); tilt.add(s); return s; };
      add('Trục Trái Đất', 0, R * 1.5, 0, { size: 0.03 });
      add('Cực Bắc', 0.07, R * 1.2, 0, { size: 0.026, color: '#ff8a80' });
      add('Cực Nam', -0.07, -R * 1.22, 0, { size: 0.026, color: '#ff8a80' });
      add('Xích đạo', 0.02, -0.03, R * 1.05, { size: 0.026, color: '#ff8a80' });
      // mặt phẳng quỹ đạo
      const disc = new THREE.Mesh(new THREE.CircleGeometry(R * 1.75, 64), basic(0xffffff, 0.18));
      disc.rotation.x = -Math.PI / 2; root.add(disc);
      root.add(ring(R * 1.75, 0.002, 0xffffff, 0.6));
      const ap = []; for (let a = 0; a <= 66.55; a += 3) ap.push(v3(0.1 * Math.cos(a * D), 0.1 * Math.sin(a * D), 0));
      root.add(tube(ap, 0.0025, 0xffeb3b));
      const L = (t, x, y, z, o) => { const s = label(t, o); s.position.set(x, y, z); root.add(s); return s; };
      L("66°33'", 0.17, 0.06, 0.02, { size: 0.026, color: '#ffeb3b' });
      L('Mặt phẳng quỹ đạo', R * 1.75, 0.03, 0, { size: 0.026 });
      L('TÂY', -R * 1.55, 0.02, 0.05, { size: 0.036, color: '#ff8a80' });
      L('ĐÔNG', R * 1.45, -0.09, 0.1, { size: 0.036, color: '#ff8a80' });
      L('NGÀY', R * 0.5, R * 0.55, R * 0.9, { size: 0.032, color: '#fff59d' });
      L('ĐÊM', -R * 0.6, R * 0.55, R * 0.8, { size: 0.032, color: '#b3c7ff' });
      L('Quay từ Tây sang Đông · 1 vòng = 24 giờ', 0, -R * 1.6, 0, { size: 0.026 });
      return {
        root,
        update(t, dt) { spin.rotation.y += dt * 0.55; setSun(mat, sunL, root); },
      };
    },
  },
  {
    page: 121, fig: 4, mode: 'stand', lift: 0.34,
    title: 'Sự lệch hướng chuyển động của vật thể trên Trái Đất',
    info: 'Do Trái Đất tự quay, các vật chuyển động trên bề mặt bị lệch hướng: ở bán cầu Bắc lệch về bên phải, ở bán cầu Nam lệch về bên trái so với hướng ban đầu (lực Cô-ri-ô-lít).',
    build() {
      const root = new THREE.Group(); lights(root, 1.1);
      const R = 0.27;
      const tilt = new THREE.Group(); tilt.rotation.z = -20 * D; root.add(tilt);
      const spin = new THREE.Group(); tilt.add(spin);
      spin.add(hot(earthLit(R), 'Lệch hướng trong thực tế', 'Sự lệch hướng ảnh hưởng tới hướng gió, hướng chảy của dòng biển, dòng sông, và cả đường bay của tên lửa, máy bay. Nhà toán học Cô-ri-ô-lít (người Pháp) là người đầu tiên giải thích hiện tượng này, năm 1835.'));
      tilt.add(latRing(0, R * 1.004, 0.0022, 0xffffff, 0.8));
      tilt.add(tube([v3(0, -R * 1.3, 0), v3(0, R * 1.3, 0)], 0.003, 0xffffff));
      const P = (f) => { const a = []; for (let i = 0; i <= 24; i++) { const s = i / 24; a.push(ll(...f(s), R * 1.012)); } return a; };
      const movers = [];
      for (const L0 of [0, 90, 180, 270]) {
        const sets = [
          [s => [8 + 28 * s, L0], s => [8 + 27 * s, L0 + 20 * s * s]],
          [s => [30, L0 + 40 + 35 * s], s => [30 - 12 * s * s, L0 + 40 + 34 * s]],
          [s => [-8 - 28 * s, L0], s => [-8 - 27 * s, L0 + 20 * s * s]],
          [s => [-30, L0 + 40 + 35 * s], s => [-30 + 12 * s * s, L0 + 40 + 34 * s]],
        ];
        for (const [f0, f1] of sets) {
          spin.add(dashed(P(f0), 0xffffff, 0.01));
          const p1 = P(f1);
          spin.add(curveArrow(p1, 0.0035, 0xff1744, 0.022));
          const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 8), basic(0xffea00));
          spin.add(dot);
          movers.push({ dot, curve: new THREE.CatmullRomCurve3(p1), ph: Math.random() });
        }
      }
      const L = (t, x, y, z, o) => { const s = label(t, o); s.position.set(x, y, z); root.add(s); return s; };
      L('Bán cầu Bắc:\nlệch về bên PHẢI', -R * 1.55, R * 0.6, 0, { size: 0.026, color: '#ffcdd2' });
      L('Bán cầu Nam:\nlệch về bên TRÁI', -R * 1.55, -R * 0.6, 0, { size: 0.026, color: '#ffcdd2' });
      L('- - - Hướng ban đầu\n—— Hướng sau khi lệch', R * 1.45, -R * 1.05, 0, { size: 0.022 });
      L('Cực Bắc', 0.1, R * 1.32, 0, { size: 0.026 });
      L('Cực Nam', -0.1, -R * 1.32, 0, { size: 0.026 });
      L('TÂY', -R * 1.3, 0.02, 0.06, { size: 0.03, color: '#ff8a80' });
      L('ĐÔNG', R * 1.3, 0.02, 0.06, { size: 0.03, color: '#ff8a80' });
      return {
        root,
        update(t, dt) {
          spin.rotation.y += dt * 0.25;
          for (const m of movers) m.dot.position.copy(m.curve.getPoint(((t * 0.35 + m.ph) % 1)));
        },
      };
    },
  },
  {
    page: 122, fig: 1, mode: 'flat',
    title: 'Trái Đất chuyển động quanh Mặt Trời',
    info: 'Trái Đất chuyển động quanh Mặt Trời theo quỹ đạo hình elip, hướng từ Tây sang Đông, hết một vòng 365 ngày 6 giờ. Trong khi chuyển động, trục Trái Đất luôn nghiêng 66°33′ so với mặt phẳng quỹ đạo và không đổi hướng.',
    build() {
      const root = new THREE.Group(); root.add(new THREE.AmbientLight(0xffffff, 0.6));
      const sys = new THREE.Group(); sys.position.y = 0.1; root.add(sys);
      const A = 0.4, B = 0.22, T = 32;
      sys.add(hot(sun(0.05), 'Mặt Trời', 'Trái Đất chuyển động quanh Mặt Trời theo hướng từ Tây sang Đông, trên quỹ đạo hình elip gần tròn. Khoảng cách trung bình từ Trái Đất đến Mặt Trời khoảng 150 triệu km.'));
      const pts = []; for (let i = 0; i <= 128; i++) { const a = (i / 128) * Math.PI * 2; pts.push(v3(A * Math.cos(a), 0, B * Math.sin(a))); }
      sys.add(tube(pts, 0.0022, 0xffffff, 0.7, true));
      const posAt = (al) => v3(A * Math.cos(al), 0, B * Math.sin(al));
      for (const al of [-Math.PI * 0.75, Math.PI * 0.75, Math.PI * 0.25, -Math.PI * 0.25]) {
        const c = cone(0xff4081, 0.01, 0.026); c.position.copy(posAt(al));
        const tg = v3(A * Math.sin(al), 0, -B * Math.cos(al)).normalize();
        c.quaternion.setFromUnitVectors(v3(0, 1, 0), tg); sys.add(c);
      }
      const marks = [[-Math.PI / 2, '21 tháng 3\n(Xuân phân)'], [Math.PI, '22 tháng 6\n(Hạ chí)'], [Math.PI / 2, '23 tháng 9\n(Thu phân)'], [0, '22 tháng 12\n(Đông chí)']];
      for (const [al, txt] of marks) {
        const p = posAt(al); const out = p.clone().setY(0).normalize();
        const s = label(txt, { size: 0.022, color: '#ffe082' }); s.position.copy(p.clone().add(out.multiplyScalar(0.1)).setY(0.05)); sys.add(s);
        const d = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 8), basic(0xffe082)); d.position.copy(p); sys.add(d);
      }
      for (const [k, x, y] of [[0, -0.12, 0.06]]) { const s = label('Mặt Trời', { size: 0.024, color: '#ffd54f' }); s.position.set(0, 0.08, 0); sys.add(s); }
      const earth = new THREE.Group(); sys.add(earth);
      const tilt = new THREE.Group(); tilt.rotation.z = -23.45 * D; earth.add(tilt);
      const spin = new THREE.Group(); tilt.add(spin);
      const r = 0.05, mat = earthShaded();
      spin.add(hot(new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), mat), 'Trái Đất trên quỹ đạo', 'Trái Đất đi hết một vòng quanh Mặt Trời trong 365 ngày 6 giờ. Vì vậy cứ 4 năm lại có một năm nhuận 366 ngày (tháng 2 có 29 ngày). Trục Trái Đất luôn nghiêng 66°33′ và không đổi hướng, nên có các mùa trong năm.'));
      const hitE = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hot(hitE, 'Trái Đất trên quỹ đạo', 'Trái Đất đi hết một vòng quanh Mặt Trời trong 365 ngày 6 giờ. Vì vậy cứ 4 năm lại có một năm nhuận 366 ngày (tháng 2 có 29 ngày). Trục Trái Đất luôn nghiêng 66°33′ và không đổi hướng, nên có các mùa trong năm.'); earth.add(hitE);
      tilt.add(tube([v3(0, -r * 1.6, 0), v3(0, r * 1.6, 0)], 0.0018, 0xffffff));
      tilt.add(latRing(0, r * 1.01, 0.0012, 0xff5252));
      const dl = label('', { size: 0.024, color: '#e1f5fe' }); dl.position.set(-0.3, 0.03, B + 0.14); sys.add(dl);
      const n1 = label('1 vòng quanh Mặt Trời: 365 ngày 6 giờ', { size: 0.022 }); n1.position.set(-0.3, 0.02, -B - 0.13); sys.add(n1);
      const n2 = label("Trục nghiêng 66°33', không đổi hướng", { size: 0.022 }); n2.position.set(0.3, 0.02, B + 0.13); sys.add(n2);
      const season = ['mùa xuân', 'mùa hạ', 'mùa thu', 'mùa đông'];
      const sw = new THREE.Vector3(), ew = new THREE.Vector3(), sn = sys.children[0];
      return {
        root,
        update(t, dt) {
          const f = (t / T) % 1, al = -Math.PI / 2 - f * Math.PI * 2;
          earth.position.copy(posAt(al)); spin.rotation.y += dt * 3;
          const dt0 = new Date(2025, 2, 21 + Math.floor(f * 365.25));
          const sN = season[Math.floor(f * 4) % 4], sS = season[(Math.floor(f * 4) + 2) % 4];
          dl.set(`Ngày ${dt0.getDate()}/${dt0.getMonth() + 1}\nBán cầu Bắc: ${sN}\nBán cầu Nam: ${sS}`);
          sn.getWorldPosition(sw); earth.getWorldPosition(ew);
          mat.uniforms.sunDir.value.copy(sw.sub(ew).normalize());
        },
      };
    },
  },
  {
    page: 123, fig: 2, mode: 'stand', lift: 0.3,
    title: 'Góc chiếu của tia sáng mặt trời tới Trái Đất',
    info: 'Trục Trái Đất nghiêng và không đổi hướng nên hai bán cầu luân phiên ngả về phía Mặt Trời. Ngày 22/6 bán cầu Bắc ngả về phía Mặt Trời, nhận nhiều ánh sáng và nhiệt: là mùa nóng. Ngày 22/12 thì ngược lại.',
    build() { return twoEarths(false); },
  },
  {
    page: 124, fig: 4, mode: 'stand', lift: 0.3,
    title: 'Độ dài ban ngày và ban đêm trên Trái Đất',
    info: 'Ngày 22/6, bán cầu Bắc có ngày dài đêm ngắn, bán cầu Nam ngày ngắn đêm dài. Ngày 22/12 hiện tượng diễn ra ngược lại. Xích đạo quanh năm ngày dài bằng đêm; ở cực có 6 tháng ngày, 6 tháng đêm.',
    build() { return twoEarths(true); },
  },
  {
    page: 129, fig: 1, mode: 'stand', lift: 0.32,
    title: 'Cấu tạo bên trong của Trái Đất',
    info: 'Trái Đất gồm ba lớp, từ ngoài vào trong: vỏ Trái Đất (mỏng, rắn), man-ti (quánh dẻo đến rắn) và nhân (lỏng đến rắn, nóng nhất, khoảng 5 000°C).',
    build() {
      const root = new THREE.Group(); lights(root, 1.2);
      const R = 0.27;
      const body = new THREE.Group(); root.add(body);
      const shell = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 48, Math.PI, Math.PI * 1.5), new THREE.MeshStandardMaterial({ map: tex(EARTH, true), roughness: 0.9, side: THREE.DoubleSide }));
      body.add(hot(shell, 'Vỏ Trái Đất', 'Lớp ngoài cùng, mỏng nhất (5 – 70 km), ở trạng thái rắn. Vỏ dưới đại dương mỏng, vỏ dưới lục địa dày. Vỏ Trái Đất bị chia thành nhiều mảng kiến tạo, và là nơi tồn tại sự sống.'));
      const layers = [
        [0.93, 1, 0x8d5a2b, 0, 'Vỏ Trái Đất', 'Lớp ngoài cùng, mỏng nhất (5 – 70 km), ở trạng thái rắn. Vỏ dưới đại dương mỏng, vỏ dưới lục địa dày. Vỏ Trái Đất bị chia thành nhiều mảng kiến tạo, và là nơi tồn tại sự sống. (Trong mô hình, lớp vỏ được vẽ dày hơn thực tế để dễ nhìn.)'],
        [0.545, 0.93, 0xf08a3c, 0.15, 'Man-ti', 'Lớp giữa, dày khoảng 2 900 km. Vật chất ở trạng thái quánh dẻo (phần trên) đến rắn (phần dưới), nhiệt độ từ 1 500°C đến 3 700°C. Sự chuyển động của vật chất quánh dẻo làm các mảng kiến tạo dịch chuyển.'],
        [0.19, 0.545, 0xff5a1f, 0.45, 'Nhân ngoài', 'Phần ngoài của nhân Trái Đất, vật chất ở trạng thái lỏng, chủ yếu là sắt và niken. Nhân Trái Đất dày khoảng 3 400 km.'],
        [0, 0.19, 0xffd54f, 0.8, 'Nhân trong', 'Phần trong cùng của Trái Đất, ở trạng thái rắn dù rất nóng (khoảng 5 000°C), do bị nén bởi áp suất cực lớn.'],
      ];
      const glow = [];
      for (const phi of [Math.PI / 2, Math.PI]) {
        const face = new THREE.Group(); face.rotation.y = Math.PI + phi; body.add(face);
        for (const [a, b, col, em, nm, tx] of layers) {
          const m = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: em, roughness: 0.8, side: THREE.DoubleSide });
          const g = a > 0 ? new THREE.RingGeometry(a * R, b * R, 64, 1, -Math.PI / 2, Math.PI) : new THREE.CircleGeometry(b * R, 48, -Math.PI / 2, Math.PI);
          face.add(hot(new THREE.Mesh(g, m), nm, tx)); if (em > 0.4) glow.push(m);
        }
      }
      const fp = (r, e, phi) => { const d = v3(-Math.cos(phi), 0, Math.sin(phi)); return d.multiplyScalar(r * Math.cos(e * D)).add(v3(0, r * Math.sin(e * D), 0)); };
      const call = (txt, p, at, col) => {
        const s = label(txt, { size: 0.022, color: col }); s.position.copy(at); body.add(s);
        body.add(tube([p, at], 0.0012, 0xffffff, 0.9));
        const d = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 8), basic(0xffffff)); d.position.copy(p); body.add(d);
      };
      call('Vỏ Trái Đất\nDày 5 – 70 km · Rắn\nXuống sâu nhiệt độ tăng,\ntối đa 1 000°C', fp(R * 0.965, 40, Math.PI / 2), v3(-0.3, 0.33, 0.28), '#ffe0b2');
      call('Man-ti\nDày 2 900 km\nQuánh dẻo → Rắn\n1 500°C – 3 700°C', fp(R * 0.74, 25, Math.PI), v3(0.48, 0.25, 0.1), '#ffcc80');
      call('Nhân\nDày khoảng 3 400 km\nLỏng → Rắn\nKhoảng 5 000°C', fp(R * 0.3, -20, Math.PI * 0.75), v3(0.42, -0.25, 0.3), '#ffab91');
      return {
        root,
        update(t) {
          body.rotation.y = -0.75 + 0.3 * Math.sin(t * 0.4);
          body.rotation.x = 0.25;
          for (const m of glow) m.emissiveIntensity = 0.6 + 0.35 * Math.sin(t * 3);
          const k = Math.min(1, t / 1.5); body.scale.setScalar(0.4 + 0.6 * (1 - Math.pow(1 - k, 3)));
        },
      };
    },
  },
  {
    page: 132, fig: 5, mode: 'flat',
    title: 'Hiện tượng tạo núi do hai mảng kiến tạo xô vào nhau',
    info: 'Hai mảng kiến tạo xô vào nhau làm đất đá ở đới tiếp giáp bị dồn ép, uốn lên thành núi. Vùng núi trẻ tiếp tục được nâng cao do nội sinh mạnh hơn ngoại sinh; vùng núi già bị bào mòn mạnh.',
    build() {
      const root = new THREE.Group(); lights(root, 1.2);
      const W = 0.86, Dp = 0.3, yM = 0.09, yP = 0.17;
      const box = (w, h, d, col, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })); m.position.set(x, y, 0); root.add(m); return m; };
      const MP = 'Lớp vỏ Trái Đất bị chia thành nhiều mảng kiến tạo lớn nhỏ. Các mảng di chuyển rất chậm, mỗi năm chỉ vài cm, có thể xô vào nhau hoặc tách xa nhau.';
      hot(box(W, yM, Dp, 0xe8703a, 0, yM / 2), 'Man-ti', 'Vật chất quánh dẻo trong man-ti chuyển động chậm, kéo theo các mảng kiến tạo phía trên dịch chuyển. Đây là nguồn năng lượng của quá trình nội sinh.');
      hot(box(W / 2, yP - yM, Dp, 0x8f8576, -W / 4, (yM + yP) / 2), 'Mảng lục địa', MP);
      hot(box(W / 2, yP - yM, Dp, 0xa89d8c, W / 4, (yM + yP) / 2), 'Mảng lục địa', MP);
      const slabPiv = new THREE.Group(); slabPiv.position.set(-0.01, yP - 0.01, 0); slabPiv.rotation.z = -52 * D; root.add(slabPiv);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, Dp + 0.006), new THREE.MeshStandardMaterial({ color: 0x7d7366, roughness: 0.9 }));
      slabPiv.add(slab);
      const SX = 90, SZ = 30;
      const geo = new THREE.PlaneGeometry(W, Dp, SX, SZ); geo.rotateX(-Math.PI / 2);
      const col = new Float32Array(geo.attributes.position.count * 3); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const terr = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
      terr.position.y = yP; root.add(hot(terr, 'Dãy núi', 'Ở đới tiếp giáp, đất đá bị dồn ép, uốn lên thành núi (nội sinh). Đồng thời núi bị gió, mưa, nước chảy bào mòn (ngoại sinh). Ví dụ: dãy Hi-ma-lay-a hình thành khi mảng Ấn Độ xô vào mảng Á – Âu và đến nay vẫn đang được nâng cao.'));
      const base = geo.attributes.position.array.slice();
      const cA = new THREE.Color(0xb8a98a), cB = new THREE.Color(0x7a6045), cC = new THREE.Color(0xf4f4f4), tmp = new THREE.Color();
      const height = (x, z, k) => {
        const e = (1 - Math.pow(Math.abs(2 * z / Dp), 8)) * (1 - Math.pow(Math.abs(2 * x / W), 8));
        const ridge = Math.exp(-Math.pow(x / 0.07, 2)) * (0.62 + 0.25 * Math.sin(z * 41 + 1.3) * Math.cos(z * 23) + 0.13 * Math.sin(z * 97 + x * 60));
        const side = 0.35 * Math.exp(-Math.pow((x - 0.08) / 0.04, 2)) * Math.pow(Math.sin(z * 55 + 0.5), 2) + 0.3 * Math.exp(-Math.pow((x + 0.07) / 0.035, 2)) * Math.pow(Math.sin(z * 47), 2);
        return e * (0.012 + k * 0.14 * (ridge + side));
      };
      let lastK = -1;
      const setTerrain = (k) => {
        if (Math.abs(k - lastK) < 0.002) return; lastK = k;
        const p = geo.attributes.position.array;
        for (let i = 0; i < p.length; i += 3) {
          const h = height(base[i], base[i + 2], k); p[i + 1] = h;
          const u = h / 0.14;
          if (u < 0.35) tmp.copy(cA).lerp(cB, u / 0.35); else tmp.copy(cB).lerp(cC, Math.min(1, (u - 0.35) / 0.4));
          col[i] = tmp.r; col[i + 1] = tmp.g; col[i + 2] = tmp.b;
        }
        geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.computeVertexNormals();
      };
      const zF = Dp / 2 + 0.015;
      const arrows = [];
      const mk = (x, y, dir) => { const g = arrow(v3(-0.05, 0, 0), v3(0.05, 0, 0), 0xff3d00, 0.006, 0.03); const h = new THREE.Group(); h.add(g); h.position.set(x, y, zF); h.rotation.z = dir; root.add(h); arrows.push({ h, x, y, dir }); };
      mk(-0.24, 0.13, 0); mk(0.24, 0.13, Math.PI); mk(-0.27, 0.045, 0); mk(0.27, 0.045, Math.PI);
      const L = (t, x, y, z, o) => { const s = label(t, o); s.position.set(x, y, z); root.add(s); return s; };
      L('Mảng lục địa', -0.27, 0.2, zF + 0.02, { size: 0.026 });
      L('Mảng lục địa', 0.27, 0.2, zF + 0.02, { size: 0.026 });
      L('Man-ti', -0.36, 0.03, zF + 0.02, { size: 0.026, color: '#ffe0b2' });
      L('Man-ti', 0.36, 0.03, zF + 0.02, { size: 0.026, color: '#ffe0b2' });
      L('Cao nguyên', -0.3, yP + 0.06, -0.05, { size: 0.024 });
      L('Cao nguyên', 0.3, yP + 0.06, -0.05, { size: 0.024 });
      L('→ ← Hướng di chuyển của mảng kiến tạo', 0, -0.03, zF + 0.04, { size: 0.022, color: '#ffab91' });
      const mt = L('Dãy núi', 0, 0.4, 0, { size: 0.03, color: '#fff59d' });
      const CY = 14;
      return {
        root,
        update(t) {
          const c = t % CY;
          const k = c < 9 ? 0.5 - 0.5 * Math.cos(Math.PI * c / 9) : c < 13 ? 1 : 1 - (c - 13);
          setTerrain(k);
          const L = 0.03 + 0.17 * k; slab.scale.x = L; slab.position.x = L / 2;
          mt.position.y = yP + 0.03 + 0.14 * k * 0.9 + 0.03; mt.material.opacity = THREE.MathUtils.clamp((k - 0.35) * 3, 0, 1);
          const off = ((t * 0.6) % 1) * 0.05;
          for (const a of arrows) a.h.position.x = a.x + (a.dir === 0 ? off : -off);
        },
      };
    },
  },
];

// Hai quả địa cầu ngày 22/6 và 22/12 (hình 2 trang 123 và hình 4 trang 124)
function twoEarths(dayNight) {
  const root = new THREE.Group();
  const R = 0.15, X = 0.34;
  root.add(sun(0.035));
  for (let y = -0.12; y <= 0.121; y += 0.04) {
    root.add(arrow(v3(0.06, y, 0), v3(0.16, y, 0), 0xff3b30, 0.003, 0.018));
    root.add(arrow(v3(-0.06, y, 0), v3(-0.16, y, 0), 0xff3b30, 0.003, 0.018));
  }
  const tl = label('TIA SÁNG MẶT TRỜI', { size: 0.024, color: '#ff8a80' }); tl.position.set(0, 0.19, 0); root.add(tl);
  const earths = [];
  const tiltQ = new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), -23.45 * D);
  for (const side of [-1, 1]) {
    const june = side < 0;
    const sunL = v3(-side, 0, 0);
    const g = new THREE.Group(); g.position.x = side * X; root.add(g);
    const tilt = new THREE.Group(); tilt.quaternion.copy(tiltQ); g.add(tilt);
    const spin = new THREE.Group(); tilt.add(spin);
    const mat = earthShaded();
    spin.add(hot(new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), mat), june ? 'Ngày 22 tháng 6 (Hạ chí)' : 'Ngày 22 tháng 12 (Đông chí)', dayNight
      ? (june ? 'Bán cầu Bắc ngả về phía Mặt Trời: ngày dài, đêm ngắn. Càng lên vĩ độ cao ngày càng dài; từ vòng cực Bắc lên cực Bắc có ngày dài 24 giờ. Bán cầu Nam thì ngược lại. Ở Xích đạo ngày luôn dài bằng đêm.'
              : 'Bán cầu Nam ngả về phía Mặt Trời: ngày dài, đêm ngắn. Từ vòng cực Nam xuống cực Nam có ngày dài 24 giờ, còn từ vòng cực Bắc lên cực Bắc có đêm dài 24 giờ. Ở Xích đạo ngày luôn dài bằng đêm.')
      : (june ? 'Tia sáng Mặt Trời chiếu vuông góc với mặt đất tại Chí tuyến Bắc (23°27′B). Bán cầu Bắc nhận nhiều ánh sáng và nhiệt: đang là mùa nóng (mùa hạ). Bán cầu Nam là mùa lạnh (mùa đông).'
              : 'Tia sáng Mặt Trời chiếu vuông góc với mặt đất tại Chí tuyến Nam (23°27′N). Bán cầu Nam đang là mùa nóng, bán cầu Bắc là mùa lạnh. Mùa ở hai bán cầu luôn trái ngược nhau.')));
    tilt.add(tube([v3(0, -R * 1.4, 0), v3(0, R * 1.4, 0)], 0.0022, 0xffffff));
    const lats = [[66.55, 'Vòng cực Bắc'], [23.45, 'Chí tuyến Bắc'], [0, 'Xích đạo'], [-23.45, 'Chí tuyến Nam'], [-66.55, 'Vòng cực Nam']];
    const invT = tiltQ.clone();
    for (const [la, name] of lats) {
      const rg = latRing(la, R * 1.008, la === 0 ? 0.0025 : 0.0018, 0xffffff);
      if (dayNight) {
        // tô màu phần ngày (vàng) và phần đêm (xanh tím) trên mỗi vĩ tuyến
        const gg = rg.geometry; const p = gg.attributes.position; const cc = new Float32Array(p.count * 3); const tv = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
          tv.set(p.getX(i), p.getY(i), p.getZ(i)).applyEuler(rg.rotation).add(rg.position).applyQuaternion(invT);
          const lit = tv.dot(sunL) > 0; const c = lit ? [1, 0.85, 0.2] : [0.35, 0.35, 0.9];
          cc[i * 3] = c[0]; cc[i * 3 + 1] = c[1]; cc[i * 3 + 2] = c[2];
        }
        gg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
        rg.material = new THREE.MeshBasicMaterial({ vertexColors: true });
        rg.geometry = new THREE.TorusGeometry(R * Math.cos(la * D) * 1.008, 0.0035, 6, 96);
        rg.geometry.setAttribute('color', new THREE.BufferAttribute(cc, 3));
      } else if (Math.abs(la) > 20 && Math.abs(la) < 30) rg.material = basic(0xffd740);
      else if (Math.abs(la) > 60) rg.material = basic(0x80d8ff);
      tilt.add(rg);
      const s = label(name, { size: 0.021, color: '#e3f2fd' });
      s.position.copy(ll(la, 0, R * 1.0)).setX(-side * 0); // tạm
      const lp = v3(Math.cos(la * D) * R * side * 1.02, Math.sin(la * D) * R, 0).applyQuaternion(tiltQ);
      s.center.set(side > 0 ? 0 : 1, 0.5);
      s.position.copy(lp).add(v3(side * 0.012, 0, 0));
      if (!dayNight || la === 0) g.add(s);
    }
    const L = (t, x, y, z, o) => { const s = label(t, o); s.position.set(x, y, z); g.add(s); return s; };
    const nTop = v3(0, R * 1.4, 0).applyQuaternion(tiltQ);
    L('Trục Trái Đất', nTop.x + 0.03, nTop.y + 0.025, 0, { size: 0.02 });
    L(june ? 'Ngày 22 tháng 6' : 'Ngày 22 tháng 12', 0, -R - 0.06, 0, { size: 0.026, color: '#ffe082' });
    if (!dayNight) {
      L(june ? 'BCB: mùa nóng\nBCN: mùa lạnh' : 'BCB: mùa lạnh\nBCN: mùa nóng', 0, -R - 0.125, 0, { size: 0.021 });
      // tia sáng chiếu vuông góc
      const hit = sunL.clone().multiplyScalar(R);
      g.add(arrow(sunL.clone().multiplyScalar(R + 0.11).setY(0.0), hit.clone().multiplyScalar(1.01), 0xffeb3b, 0.005, 0.025));
      L(june ? 'Chiếu vuông góc\nChí tuyến Bắc' : 'Chiếu vuông góc\nChí tuyến Nam', sunL.x * (R + 0.05), -0.055, 0.03, { size: 0.02, color: '#fff59d' });
    } else {
      L(june ? 'BCB: ngày dài, đêm ngắn\nBCN: ngày ngắn, đêm dài' : 'BCB: ngày ngắn, đêm dài\nBCN: ngày dài, đêm ngắn', 0, -R - 0.125, 0, { size: 0.021 });
      const term = new THREE.Mesh(new THREE.TorusGeometry(R * 1.02, 0.0025, 6, 96), basic(0xffffff, 0.9)); term.rotation.y = Math.PI / 2; g.add(term);
      L('Đường phân chia sáng tối', 0, R + 0.03, 0.02, { size: 0.021 });
      L('NGÀY', sunL.x * R * 0.5, 0, R * 0.95, { size: 0.026, color: '#fff59d' });
      L('ĐÊM', -sunL.x * R * 0.5, 0, R * 0.95, { size: 0.026, color: '#b3c7ff' });
      L(june ? 'Cực Bắc: ngày 24 giờ' : 'Cực Bắc: đêm 24 giờ', -side * 0.02, R * 1.2, 0, { size: 0.02, color: '#e1f5fe' });
    }
    earths.push({ spin, mat, sunL });
  }
  return {
    root,
    update(t, dt) { for (const e of earths) { e.spin.rotation.y += dt * 0.5; setSun(e.mat, e.sunL, root); } },
  };
}

// Gắn mô hình vào khung của ảnh (dùng chung cho AR và trang xem thử)
export function mount(def) {
  const frame = new THREE.Group();
  const wrap = new THREE.Group(); frame.add(wrap);
  if (def.mode === 'flat') wrap.rotation.x = Math.PI / 2;
  else { wrap.rotation.x = 1.15; wrap.position.z = def.lift || 0.3; wrap.position.y = 0.05; }
  const built = def.build();
  wrap.add(built.root);
  const picks = []; built.root.traverse(o => { if (o.userData.hot) picks.push(o); });
  return { frame, picks, t: 0, update: (dt, cam) => { const t = (frame.userData.t = (frame.userData.t || 0) + dt); built.update(t, dt, cam); }, reset: () => { frame.userData.t = 0; } };
}

// Tìm vật thể được chạm (bỏ qua vật đang ẩn)
const _ray = new THREE.Raycaster();
export function pickAt(inst, cam, ndcX, ndcY) {
  if (!inst) return null;
  _ray.setFromCamera({ x: ndcX, y: ndcY }, cam);
  const hits = _ray.intersectObjects(inst.picks, true);
  for (const h of hits) {
    let o = h.object, ok = true, info = null;
    for (let p = o; p; p = p.parent) { if (!p.visible) { ok = false; break; } if (!info && p.userData.hot) info = p.userData.hot; }
    if (o.isSprite && o.material.opacity < 0.3) ok = false;
    if (ok && info) return info;
  }
  return null;
}
