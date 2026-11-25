(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lowPowerDevice = navigator.connection?.saveData
    || (navigator.deviceMemory && navigator.deviceMemory <= 2)
    || window.innerWidth < 600;

  if (reducedMotion) return;
  if (!window.THREE) {
    console.error("Three.js did not load; skipping the animated portfolio background.");
    return;
  }

  const THREE = window.THREE;
  const container = document.createElement("div");
  container.className = "terrain-canvas";
  container.setAttribute("aria-hidden", "true");
  document.body.appendChild(container);

  const width = window.innerWidth;
  const height = window.innerHeight;
  const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 2000);
  camera.position.set(0, 70, 160);
  camera.lookAt(0, -10, 0);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !lowPowerDevice,
      powerPreference: "low-power",
    });
  } catch (error) {
    container.remove();
    console.error("Could not initialize the portfolio's 3D background.", error);
    return;
  }

  const pixelRatio = Math.min(window.devicePixelRatio || 1, lowPowerDevice ? 1 : 1.5);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height);
  renderer.setClearColor(0x0e3b2c, 0);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0e3b2c, 0.0028);

  const columns = lowPowerDevice ? 36 : 55;
  const rows = lowPowerDevice ? 36 : 55;
  const spacing = 12;
  const planeDepth = rows * spacing;
  const geometry = new THREE.PlaneGeometry(
    columns * spacing,
    planeDepth,
    columns - 1,
    rows - 1,
  );
  geometry.rotateX(-Math.PI / 2);

  const positionAttribute = geometry.attributes.position;
  const originalPositions = new Float32Array(positionAttribute.array);
  const vertexCount = positionAttribute.count;

  const wireMaterial = new THREE.MeshBasicMaterial({
    color: 0x62ae86,
    wireframe: true,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
  });
  const terrain = new THREE.Mesh(geometry, wireMaterial);
  terrain.position.y = -35;
  scene.add(terrain);

  const nodeGeometry = new THREE.BufferGeometry();
  nodeGeometry.setAttribute("position", positionAttribute);
  const colors = new Float32Array(vertexCount * 3);
  const copper = new THREE.Color(0xd9a066);
  const silk = new THREE.Color(0xf4f2e8);
  const green = new THREE.Color(0x73c99a);

  for (let index = 0; index < vertexCount; index += 1) {
    const color = Math.random() > 0.74 ? silk : Math.random() > 0.35 ? copper : green;
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }
  nodeGeometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const pointCanvas = document.createElement("canvas");
  pointCanvas.width = 32;
  pointCanvas.height = 32;
  const context = pointCanvas.getContext("2d");
  if (!context) {
    renderer.dispose();
    container.remove();
    console.error("Could not create the portfolio's 3D background point texture.");
    return;
  }

  const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.35, "rgba(217,160,102,0.9)");
  gradient.addColorStop(1, "rgba(115,201,154,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 32, 32);

  const pointsMaterial = new THREE.PointsMaterial({
    size: lowPowerDevice ? 3.2 : 4.2,
    vertexColors: true,
    map: new THREE.CanvasTexture(pointCanvas),
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const nodes = new THREE.Points(nodeGeometry, pointsMaterial);
  nodes.position.y = -35;
  scene.add(nodes);

  const pulseCount = lowPowerDevice ? 10 : 24;
  const pulses = [];
  const pulseMaterial = new THREE.LineBasicMaterial({
    color: 0xd9a066,
    transparent: true,
    opacity: 0.76,
    blending: THREE.AdditiveBlending,
  });

  for (let index = 0; index < pulseCount; index += 1) {
    const length = 35 + Math.random() * 45;
    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 0, length]), 3),
    );

    const line = new THREE.Line(lineGeometry, pulseMaterial);
    line.position.y = -34.5;
    line.userData = {
      alongDepth: Math.random() > 0.4,
      speed: (1.2 + Math.random() * 1.4) * (Math.random() > 0.5 ? 1 : -1),
      lane: (Math.floor(Math.random() * columns) - columns / 2) * spacing,
      progress: (Math.random() - 0.5) * planeDepth,
      bound: planeDepth / 2,
    };
    if (!line.userData.alongDepth) line.rotation.y = Math.PI / 2;
    scene.add(line);
    pulses.push(line);
  }

  const mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
  const raycaster = new THREE.Raycaster();
  const mousePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 35);
  const planeIntersection = new THREE.Vector3();
  const cursorWorldPosition = new THREE.Vector3(9999, -35, 9999);
  let scrollPosition = window.scrollY;
  let targetScrollPosition = scrollPosition;
  let frameId = 0;
  let lastFrameTime = 0;
  let lastRenderTime = 0;
  let disposed = false;
  const frameInterval = lowPowerDevice ? 1000 / 24 : 1000 / 30;
  const clock = new THREE.Clock();

  const onPointerMove = (event) => {
    if (event.pointerType === "touch") return;
    mouse.targetX = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.targetY = -(event.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(new THREE.Vector2(mouse.targetX, mouse.targetY), camera);
    if (raycaster.ray.intersectPlane(mousePlane, planeIntersection)) {
      cursorWorldPosition.copy(planeIntersection);
    }
  };

  const onScroll = () => {
    targetScrollPosition = window.scrollY;
  };

  const onResize = () => {
    const nextWidth = window.innerWidth;
    const nextHeight = window.innerHeight;
    camera.aspect = nextWidth / nextHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPowerDevice ? 1 : 1.5));
    renderer.setSize(nextWidth, nextHeight);
  };

  const renderFrame = (timestamp) => {
    if (disposed || document.hidden) return;
    frameId = window.requestAnimationFrame(renderFrame);
    if (timestamp - lastFrameTime < frameInterval) return;

    const delta = lastRenderTime ? Math.min((timestamp - lastRenderTime) / 1000, 0.05) : 1 / 30;
    lastFrameTime = timestamp;
    lastRenderTime = timestamp;
    const time = clock.getElapsedTime();
    const smoothing = Math.min(delta * 5, 1);
    mouse.x += (mouse.targetX - mouse.x) * smoothing;
    mouse.y += (mouse.targetY - mouse.y) * smoothing;
    scrollPosition += (targetScrollPosition - scrollPosition) * smoothing;

    camera.position.z = 160 - Math.min(scrollPosition * 0.0004, 45);
    camera.position.y = 70 - Math.sin(scrollPosition * 0.0015) * 10;
    camera.position.x = mouse.x * 18;
    camera.rotation.x = -0.42 + mouse.y * 0.1 - Math.min(scrollPosition * 0.00008, 0.12);
    camera.rotation.y = -mouse.x * 0.12;

    const positions = positionAttribute.array;
    for (let index = 0; index < vertexCount; index += 1) {
      const offset = index * 3;
      const originalX = originalPositions[offset];
      const originalZ = originalPositions[offset + 2];
      let wave = Math.sin(originalX * 0.02 + time * 1.2)
        * Math.cos(originalZ * 0.02 + time) * 4.5;
      wave += Math.sin(originalX * 0.05 - time * 0.7 + originalZ * 0.04) * 2.2;

      const dx = originalX - cursorWorldPosition.x;
      const dz = originalZ - cursorWorldPosition.z;
      const distanceSquared = dx * dx + dz * dz;
      const radius = 95;
      if (distanceSquared < radius * radius) {
        wave += Math.sin((1 - Math.sqrt(distanceSquared) / radius) * Math.PI) * 18;
      }

      positions[offset + 1] = originalPositions[offset + 1] + wave;
    }
    positionAttribute.needsUpdate = true;
    nodeGeometry.attributes.position.needsUpdate = true;

    pulses.forEach((pulse) => {
      const data = pulse.userData;
      data.progress += data.speed * delta * 60;
      if (Math.abs(data.progress) > data.bound) {
        data.progress = -data.bound * Math.sign(data.speed);
        data.lane = (Math.floor(Math.random() * columns) - columns / 2) * spacing;
      }
      if (data.alongDepth) {
        pulse.position.x = data.lane;
        pulse.position.z = data.progress;
      } else {
        pulse.position.z = data.lane;
        pulse.position.x = data.progress;
      }
    });

    renderer.render(scene, camera);
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      window.cancelAnimationFrame(frameId);
      return;
    }
    lastFrameTime = 0;
    lastRenderTime = 0;
    frameId = window.requestAnimationFrame(renderFrame);
  };

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  frameId = window.requestAnimationFrame(renderFrame);
})();
