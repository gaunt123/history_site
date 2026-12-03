(() => {
  "use strict";

  const start = document.getElementById("compass-start");
  const stage = document.getElementById("compass-stage");
  const canvas = document.getElementById("compass-canvas");
  const poster = document.getElementById("compass-poster");
  const status = document.getElementById("compass-status");
  const controls = document.getElementById("compass-controls");
  const help = document.getElementById("compass-help");
  const minus = document.getElementById("compass-minus");
  const plus = document.getElementById("compass-plus");
  const reset = document.getElementById("compass-reset");
  const initial = { pitch: -.33, yaw: .28, zoom: 1 };

  function loadRenderer() {
    if (window.THREE) return Promise.resolve(window.THREE);
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "vendor/three-r159.min.js";
      script.onload = () => window.THREE ? resolve(window.THREE) : reject(new Error("Three.js did not load"));
      script.onerror = () => {
        script.remove();
        reject(new Error("Three.js file missing"));
      };
      document.head.append(script);
    });
  }

  function showModel(THREE) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 40);
    camera.position.set(0, 0, 12);
    const compass = makeAtlasCompass(THREE);
    scene.add(compass);
    scene.add(new THREE.HemisphereLight(0xffeed9, 0x7d777a, 2.25));
    for (const [color, intensity, x, y, z] of [
      [0xffedcd, 3.2, -3, 5, 6],
      [0xd4e5ff, 1.6, 5, -1, 2],
      [0xffd5a5, 1.8, -1, -3, -4],
    ]) {
      const light = new THREE.DirectionalLight(color, intensity);
      light.position.set(x, y, z);
      scene.add(light);
    }
    const shadowImage = document.createElement("canvas");
    shadowImage.width = shadowImage.height = 128;
    const shadowContext = shadowImage.getContext("2d");
    const gradient = shadowContext.createRadialGradient(64, 64, 5, 64, 64, 63);
    gradient.addColorStop(0, "#52412e60");
    gradient.addColorStop(1, "#52412e00");
    shadowContext.fillStyle = gradient;
    shadowContext.fillRect(0, 0, 128, 128);
    const shadow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(shadowImage), depthWrite: false, toneMapped: false,
    }));
    shadow.position.set(.13, -.22, -1.7);
    shadow.scale.set(4.35, 3.1, 1);
    scene.add(shadow);

    let { pitch, yaw, zoom } = initial;
    let frame = 0;
    const pointers = new Map();

    function draw() {
      frame = 0;
      const aspect = stage.clientWidth / stage.clientHeight;
      if (!Number.isFinite(aspect) || aspect <= 0) return;
      const height = Math.max(5.9, 5 / aspect);
      camera.top = height / 2;
      camera.bottom = -camera.top;
      camera.right = camera.top * aspect;
      camera.left = -camera.right;
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
      compass.rotation.set(pitch, yaw, .78, "YXZ");
      renderer.render(scene, camera);
    }

    function redraw() {
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function resize() {
      renderer.setSize(stage.clientWidth, stage.clientHeight, false);
      redraw();
    }

    function rotate(dx, dy) {
      yaw += dx;
      pitch = THREE.MathUtils.clamp(pitch + dy, -1.5, 1.5);
      redraw();
    }

    function setZoom(value) {
      zoom = THREE.MathUtils.clamp(value, .7, 2.7);
      minus.disabled = zoom <= .7;
      plus.disabled = zoom >= 2.7;
      redraw();
    }

    function resetView() {
      pitch = initial.pitch;
      yaw = initial.yaw;
      setZoom(initial.zoom);
    }

    function distance() {
      const [a, b] = pointers.values();
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    }

    canvas.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || pointers.size >= 2) return;
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    });
    canvas.addEventListener("pointermove", (event) => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      const before = distance();
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (before) setZoom(zoom * distance() / before);
      else rotate((event.clientX - previous.x) * .012, (event.clientY - previous.y) * .012);
    });
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
      canvas.addEventListener(name, (event) => pointers.delete(event.pointerId));
    }
    canvas.addEventListener("wheel", (event) => {
      if (document.activeElement !== canvas) return;
      event.preventDefault();
      setZoom(zoom * (event.deltaY < 0 ? 1.11 : 1 / 1.11));
    }, { passive: false });
    canvas.addEventListener("keydown", (event) => {
      switch (event.key) {
        case "ArrowLeft": rotate(-.14, 0); break;
        case "ArrowRight": rotate(.14, 0); break;
        case "ArrowUp": rotate(0, -.14); break;
        case "ArrowDown": rotate(0, .14); break;
        case "+": case "=": setZoom(zoom * 1.2); break;
        case "-": setZoom(zoom / 1.2); break;
        case "Home": resetView(); break;
        default: return;
      }
      event.preventDefault();
    });
    minus.addEventListener("click", () => setZoom(zoom / 1.2));
    plus.addEventListener("click", () => setZoom(zoom * 1.2));
    reset.addEventListener("click", resetView);
    canvas.addEventListener("webglcontextlost", () => {
      canvas.hidden = true;
      poster.hidden = false;
      controls.hidden = help.hidden = true;
      status.textContent = "3D-просмотр прерван. Перезагрузите страницу, чтобы восстановить его.";
    });

    poster.hidden = true;
    start.hidden = true;
    canvas.hidden = controls.hidden = help.hidden = false;
    canvas.focus({ preventScroll: true });
    new ResizeObserver(resize).observe(stage);
    resize();
  }

  start.hidden = false;
  start.addEventListener("click", async () => {
    start.disabled = true;
    status.textContent = "Открываю 3D-модель…";
    try {
      showModel(await loadRenderer());
      status.textContent = "";
    } catch {
      status.textContent = "Интерактивная модель недоступна в этом браузере. Музейная карточка доступна по ссылке рядом с экспонатом.";
      start.disabled = false;
    }
  });
})();
