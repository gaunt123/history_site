/* Original interpretive model based on the 1941 museum compass. */
function makeAtlasCompass(THREE) {
  const group = new THREE.Group();
  const tau = Math.PI * 2;
  const metal = (color, roughness, metalness = .36) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const enamel = metal(0x242623, .51);
  const raisedMetal = metal(0x42433b, .44);
  const wornSteel = metal(0x666456, .48, .57);
  const brass = metal(0xa78a47, .46, .52);
  const buckleMetal = metal(0x76513b, .62);
  const luminous = metal(0xd0c78a, .72, .04);
  const needleDark = metal(0x4d645b, .52);
  const needleGray = metal(0x3e4444, .57);
  const add = (geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  function cylinder(radius, thickness, z, material) {
    const mesh = add(new THREE.CylinderGeometry(radius, radius, thickness, 88), material, 0, 0, z);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  }

  const ring = (radius, thickness, z, material) =>
    add(new THREE.TorusGeometry(radius, thickness, 12, 88), material, 0, 0, z);

  function profile(points, material) {
    const mesh = add(new THREE.LatheGeometry(points.map(([radius, z]) => new THREE.Vector2(radius, z)), 96), material);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  }

  function roundedBox(width, height, depth, x, y, z, material) {
    const outline = new THREE.Shape();
    const l = -width / 2, b = -height / 2, r = width / 2, t = height / 2;
    const c = Math.min(width, height) * .22;
    outline.moveTo(l + c, b);
    outline.lineTo(r - c, b); outline.quadraticCurveTo(r, b, r, b + c);
    outline.lineTo(r, t - c); outline.quadraticCurveTo(r, t, r - c, t);
    outline.lineTo(l + c, t); outline.quadraticCurveTo(l, t, l, t - c);
    outline.lineTo(l, b + c); outline.quadraticCurveTo(l, b, l + c, b);
    return add(new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: false, curveSegments: 7 }), material, x, y, z);
  }

  function dialTexture() {
    const surface = document.createElement("canvas");
    surface.width = surface.height = 1024;
    const ctx = surface.getContext("2d");
    const cx = 512;
    const circle = (radius, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cx, radius, 0, tau);
      ctx.fill();
    };
    circle(511, "#dad2ae");
    circle(392, "#292c2b");
    circle(365, "#303331");
    ctx.strokeStyle = "#b3a57d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cx, 369, 0, tau);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "#323427";
    for (let i = 0; i < 120; i++) {
      const angle = i * tau / 120;
      ctx.save();
      ctx.translate(cx, cx);
      ctx.rotate(angle);
      ctx.lineWidth = i % 5 === 0 ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(0, -394);
      ctx.lineTo(0, i % 5 === 0 ? -421 : -409);
      ctx.stroke();
      if (i % 5 === 0) {
        ctx.fillStyle = "#24271f";
        ctx.font = "600 27px Georgia";
        ctx.fillText(String(i * 3), 0, -443);
      }
      if (i % 10 === 0) {
        ctx.fillStyle = "#504633";
        ctx.font = "24px Georgia";
        ctx.fillText(String((60 - i / 2) % 60).padStart(2, "0"), 0, -477);
      }
      if (i % 30 === 0) {
        ctx.fillStyle = "#d5c87d";
        ctx.beginPath();
        ctx.arc(0, -385, 7, 0, tau);
        ctx.fill();
      }
      ctx.restore();
    }
    const texture = new THREE.CanvasTexture(surface);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  function leatherTexture() {
    const surface = document.createElement("canvas");
    surface.width = surface.height = 128;
    const ctx = surface.getContext("2d");
    const pixels = ctx.createImageData(128, 128);
    let seed = 12041;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (1664525 * seed + 1013904223) >>> 0;
      const grain = (seed >>> 28) - 7;
      pixels.data.set([35 + grain, 28 + grain, 23 + grain, 255], i);
    }
    ctx.putImageData(pixels, 0, 0);
    const texture = new THREE.CanvasTexture(surface);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  const leather = new THREE.MeshStandardMaterial({ map: leatherTexture(), color: 0xffffff, roughness: .92 });
  const stitch = metal(0x72604a, .95, 0);
  const strapStart = 1.07;
  for (const sign of [-1, 1]) {
    const length = sign < 0 ? 2.92 : 2.73;
    const shape = new THREE.Shape();
    shape.moveTo(-.34, strapStart);
    shape.lineTo(.34, strapStart);
    shape.lineTo(.31, length - .26);
    shape.quadraticCurveTo(.29, length, 0, length + (sign < 0 ? .13 : 0));
    shape.quadraticCurveTo(-.29, length, -.31, length - .26);
    shape.closePath();
    if (sign < 0) {
      for (let y = 1.91; y < 2.81; y += .19) {
        const hole = new THREE.Path();
        hole.absarc(0, y, .047, 0, tau, true);
        shape.holes.push(hole);
      }
    }
    const strap = add(new THREE.ExtrudeGeometry(shape, {
      depth: .088, bevelEnabled: true, bevelSize: .022, bevelThickness: .022, bevelSegments: 2, curveSegments: 13,
    }), leather, 0, 0, -.195);
    if (sign < 0) strap.rotation.z = Math.PI;
    for (let y = 1.29; y < length - .18; y += .098) {
      for (const direction of [-1, 1]) {
        roundedBox(.012, .050, .010, direction * .275, sign * y, -.082, stitch);
      }
    }
  }
  for (const x of [-.35, .35]) roundedBox(.095, .51, .08, x, 2.85, -.16, buckleMetal);
  for (const y of [2.61, 3.09]) roundedBox(.78, .09, .08, 0, y, -.16, buckleMetal);
  roundedBox(.052, .39, .061, 0, 2.88, -.09, wornSteel);
  for (const y of [-1.57, 2.41]) roundedBox(.77, .12, .059, 0, y, -.08, enamel);

  cylinder(1.13, .36, -.03, enamel);
  cylinder(1.10, .036, -.214, raisedMetal);
  ring(1.02, .014, -.237, wornSteel);
  ring(.76, .009, -.234, enamel);
  profile([[1.09, -.18], [1.16, -.16], [1.23, -.10], [1.25, .055], [1.22, .18], [1.17, .245], [1.075, .245], [1.067, .198]], raisedMetal);
  ring(1.19, .024, .17, enamel);
  ring(1.125, .015, .253, wornSteel);
  ring(1.080, .012, .225, brass);
  add(new THREE.CircleGeometry(1.074, 96), new THREE.MeshBasicMaterial({ map: dialTexture() }), 0, 0, .182);
  for (let i = 0; i < 88; i++) {
    const angle = i * tau / 88;
    const grip = add(new THREE.BoxGeometry(.061, .041, .094), i % 6 === 0 ? wornSteel : enamel,
      1.228 * Math.cos(angle), 1.228 * Math.sin(angle), .075);
    grip.rotation.z = angle;
  }
  for (const y of [-1.18, 1.18]) roundedBox(.29, .20, .09, 0, y, .18, raisedMetal);
  roundedBox(.16, .37, .105, -1.205, -.12, .015, enamel);
  roundedBox(.16, .08, .045, 1.16, .08, .22, brass).rotation.z = -.22;

  const pivot = new THREE.Group();
  pivot.rotation.z = -.41;
  group.add(pivot);
  const arrow = (tip, material, halfWidth, start, z) => {
    const shape = new THREE.Shape();
    shape.moveTo(-halfWidth, start);
    shape.lineTo(0, tip);
    shape.lineTo(halfWidth, start);
    shape.closePath();
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
    mesh.position.z = z;
    pivot.add(mesh);
  };
  arrow(.89, needleDark, .13, 0, .202);
  arrow(-.78, needleGray, .13, 0, .202);
  arrow(.89, luminous, .052, .70, .205);
  const latch = roundedBox(.09, .77, .012, 0, 0, .195, brass);
  latch.rotation.z = 1.10;
  latch.position.x = -.03;
  cylinder(.095, .025, .228, brass);
  cylinder(.044, .014, .249, wornSteel);
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xddead9, transparent: true, opacity: .09, roughness: .18, metalness: .12, depthWrite: false,
  });
  const lens = add(new THREE.CircleGeometry(1.071, 96), glass, 0, 0, .263);
  lens.renderOrder = 2;

  return group;
}
