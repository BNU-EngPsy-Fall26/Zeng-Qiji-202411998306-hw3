(function () {
  'use strict';
  var canvas = document.getElementById('scene');
  var sceneError = document.getElementById('scene-error');
  if (!window.THREE) { sceneError.hidden = false; return; }
  var renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false }); }
  catch (error) { sceneError.hidden = false; return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  var scene = new THREE.Scene();
  scene.background = new THREE.Color('#eee5d2');
  scene.fog = new THREE.Fog('#eee5d2', 17, 30);
  var camera = new THREE.OrthographicCamera(-4, 4, 3.3, -3.3, 0.1, 60);
  camera.position.set(5.3, 4.4, 12);
  camera.lookAt(0, 2.15, 0);
  scene.add(new THREE.HemisphereLight('#fff8e7', '#b9a182', 2.3));
  var sunlight = new THREE.DirectionalLight('#fff0d0', 3.5);
  sunlight.position.set(-3, 8, 6);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunlight.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.1, far: 25 });
  sunlight.shadow.normalBias = 0.025;
  sunlight.shadow.bias = -0.00015;
  sunlight.shadow.radius = 4;
  scene.add(sunlight);
  var fill = new THREE.DirectionalLight('#fff8f1', 1.2);
  fill.position.set(5, 4, 4);
  scene.add(fill);
  function material(color, roughness) {
    return new THREE.MeshStandardMaterial({ color: color, roughness: roughness === undefined ? 0.8 : roughness });
  }
  var palette = {
    skin: material('#ffd0a1', 0.66), hair: material('#292620', 0.92), black: material('#302621'),
    red: material('#df4c3e'), yellow: material('#edc447'), white: material('#fff8e6'),
    blush: material('#efa18b'), wood: material('#c49c69'), oak: material('#ddbc88'),
    cream: material('#f5e9cc'), green: material('#b4c59a'), blue: material('#95b8bd'),
    wall: material('#f1e7cf'), trim: material('#dfcda6')
  };
  var sphereGeometry = new THREE.SphereGeometry(1, 40, 28);
  function mesh(geometry, mat, parent, position, scale) {
    var object = new THREE.Mesh(geometry, mat);
    if (position) object.position.set.apply(object.position, position);
    if (scale) object.scale.set.apply(object.scale, scale);
    object.castShadow = true; object.receiveShadow = true;
    (parent || scene).add(object);
    return object;
  }
  function sphere(parent, mat, position, scale) { return mesh(sphereGeometry, mat, parent, position, scale); }
  function box(parent, mat, position, scale) { return mesh(new THREE.BoxGeometry(1, 1, 1), mat, parent, position, scale); }
  function cylinder(parent, mat, position, radius, height) {
    return mesh(new THREE.CylinderGeometry(radius, radius, height, 48), mat, parent, position);
  }
  function tube(parent, mat, coordinates, radius) {
    var curve = new THREE.CatmullRomCurve3(coordinates.map(function (point) { return new THREE.Vector3().fromArray(point); }));
    return mesh(new THREE.TubeGeometry(curve, 24, radius, 10, false), mat, parent);
  }
  function roundedBox(parent, mat, position, size, radius) {
    var shape = new THREE.Shape();
    var halfWidth = size[0] / 2, halfHeight = size[1] / 2;
    shape.moveTo(-halfWidth + radius, -halfHeight);
    shape.lineTo(halfWidth - radius, -halfHeight);
    shape.quadraticCurveTo(halfWidth, -halfHeight, halfWidth, -halfHeight + radius);
    shape.lineTo(halfWidth, halfHeight - radius);
    shape.quadraticCurveTo(halfWidth, halfHeight, halfWidth - radius, halfHeight);
    shape.lineTo(-halfWidth + radius, halfHeight);
    shape.quadraticCurveTo(-halfWidth, halfHeight, -halfWidth, halfHeight - radius);
    shape.lineTo(-halfWidth, -halfHeight + radius);
    shape.quadraticCurveTo(-halfWidth, -halfHeight, -halfWidth + radius, -halfHeight);
    var geometry = new THREE.ExtrudeGeometry(shape, { depth: size[2] - radius, bevelEnabled: true, bevelSize: radius / 2, bevelThickness: radius / 2, bevelSegments: 3, steps: 1, curveSegments: 10 });
    geometry.translate(0, 0, -size[2] / 2 + radius / 2);
    return mesh(geometry, mat, parent, position);
  }
  var room = new THREE.Group(); scene.add(room);
  box(room, material('#e5cfa7'), [0, -0.16, -0.2], [12, 0.28, 9]);
  for (var plank = -5; plank <= 5; plank++) {
    box(room, material('#dbc29a'), [plank, -0.011, 0], [0.014, 0.006, 9]);
  }
  box(room, palette.wall, [0, 3, -3.8], [12, 6.2, 0.2]);
  box(room, palette.trim, [0, 0.16, -3.65], [12, 0.3, 0.14]);
  box(room, material('#e9dcc0'), [-5.5, 2.9, -1.5], [0.15, 6, 5]);
  for (var wallStripe = -5; wallStripe < 6; wallStripe++) {
    box(room, material('#eee1c3'), [wallStripe * 0.8, 2.7, -3.685], [0.035, 5.4, 0.012]);
  }
  var windowGroup = new THREE.Group(); windowGroup.position.set(-2.5, 3.5, -3.5); room.add(windowGroup);
  roundedBox(windowGroup, palette.oak, [0, 0, 0], [2, 2.15, 0.16], 0.09);
  var windowPane = material('#d8e8d6'); windowPane.emissive = new THREE.Color('#b8d7cb'); windowPane.emissiveIntensity = 0.18;
  box(windowGroup, windowPane, [0, 0, 0.11], [1.78, 1.94, 0.03]);
  box(windowGroup, palette.white, [0, 0, 0.17], [0.065, 1.94, 0.06]);
  box(windowGroup, palette.white, [0, 0, 0.17], [1.78, 0.065, 0.06]);
  sphere(windowGroup, material('#fff4c7'), [0.45, 0.52, 0.15], [0.26, 0.26, 0.018]);
  for (var curtainSide = -1; curtainSide <= 1; curtainSide += 2) {
    for (var fold = 0; fold < 4; fold++) {
      sphere(windowGroup, material(fold % 2 ? '#b5c1a0' : '#c2ccae'), [curtainSide * (0.91 + fold * 0.10), -0.02, 0.23], [0.11, 1.2, 0.10]);
    }
  }
  box(windowGroup, palette.oak, [0, -1.13, 0.23], [2.65, 0.13, 0.5]);
  var desk = new THREE.Group(); desk.position.set(-2.9, 0, -2.05); room.add(desk);
  roundedBox(desk, palette.oak, [0, 1.29, 0], [2.15, 0.17, 1.1], 0.06);
  [-0.88, 0.88].forEach(function (left) { [-0.4, 0.4].forEach(function (depth) { box(desk, palette.wood, [left, 0.62, depth], [0.12, 1.25, 0.12]); }); });
  box(desk, palette.cream, [0.45, 1.43, 0.05], [0.7, 0.06, 0.55]);
  var openBook = box(desk, material('#fffdf0'), [0.45, 1.47, 0.05], [0.62, 0.025, 0.48]); openBook.rotation.z = 0.025;
  cylinder(desk, material('#d8a56d'), [-0.58, 1.54, 0.13], 0.14, 0.4);
  for (var pencil = 0; pencil < 4; pencil++) {
    var pencilMesh = cylinder(desk, [palette.red, palette.green, palette.yellow, palette.blue][pencil], [-0.67 + pencil * 0.055, 1.86, 0.13], 0.017, 0.55);
    pencilMesh.rotation.z = (pencil - 1.5) * 0.12;
  }
  cylinder(desk, palette.green, [-0.55, 0.5, 0.9], 0.39, 0.12);
  [0, 1, 2].forEach(function (leg) {
    var angle = leg * Math.PI * 2 / 3;
    var chairLeg = cylinder(desk, palette.wood, [-0.55 + Math.cos(angle) * 0.22, 0.24, 0.9 + Math.sin(angle) * 0.22], 0.045, 0.5);
    chairLeg.rotation.z = Math.cos(angle) * 0.12;
  });
  var shelf = new THREE.Group(); shelf.position.set(3.0, 0, -2.5); room.add(shelf);
  roundedBox(shelf, palette.oak, [0, 0.87, 0], [1.8, 1.65, 0.7], 0.06);
  box(shelf, material('#c0a07c'), [0, 0.87, 0.33], [1.57, 1.4, 0.035]);
  box(shelf, palette.oak, [0, 0.86, 0.39], [1.7, 0.10, 0.12]);
  box(shelf, palette.oak, [0.15, 0.85, 0.35], [0.08, 1.5, 0.1]);
  [palette.red, palette.green, palette.blue, palette.yellow, palette.cream].forEach(function (bookMat, index) {
    var book = box(shelf, bookMat, [-0.66 + index * 0.15, 1.17, 0.42], [0.11, 0.49 + index % 2 * 0.1, 0.38]);
    book.rotation.z = (index - 2) * -0.035;
    box(shelf, palette.white, [-0.66 + index * 0.15, 1.16, 0.62], [0.065, 0.025, 0.012]);
  });
  roundedBox(shelf, material('#b6bea0'), [0.45, 0.43, 0.47], [0.53, 0.47, 0.5], 0.055);
  box(shelf, palette.cream, [0.45, 0.48, 0.73], [0.18, 0.07, 0.02]);
  var toy = new THREE.Group(); toy.position.set(-0.2, 1.75, 0.02); shelf.add(toy);
  sphere(toy, material('#ededdf'), [0, 0.16, 0], [0.26, 0.2, 0.19]);
  sphere(toy, palette.white, [0, 0.4, 0.03], [0.24, 0.21, 0.19]);
  sphere(toy, palette.white, [-0.24, 0.36, 0], [0.11, 0.22, 0.10]);
  sphere(toy, palette.white, [0.24, 0.36, 0], [0.11, 0.22, 0.10]);
  sphere(toy, palette.black, [-0.08, 0.45, 0.20], [0.024, 0.03, 0.017]);
  sphere(toy, palette.black, [0.08, 0.45, 0.20], [0.024, 0.03, 0.017]);
  sphere(toy, palette.black, [0, 0.36, 0.22], [0.045, 0.028, 0.025]);
  var poster = new THREE.Group(); poster.position.set(1.7, 3.6, -3.56); room.add(poster);
  roundedBox(poster, palette.oak, [0, 0, 0], [1.05, 1.32, 0.08], 0.025);
  box(poster, material('#e9c774'), [0, 0, 0.06], [0.91, 1.18, 0.02]);
  sphere(poster, palette.red, [0, -0.03, 0.10], [0.25, 0.32, 0.04]);
  sphere(poster, palette.green, [0, 0.28, 0.11], [0.2, 0.22, 0.04]);
  box(poster, palette.yellow, [0, 0.29, 0.16], [0.31, 0.07, 0.03]);
  var rug = cylinder(room, material('#ead49b'), [0.05, 0.012, 0.55], 2.12, 0.035); rug.scale.z = 0.77;
  var rugInset = cylinder(room, material('#eedba9'), [0.05, 0.034, 0.55], 1.96, 0.018); rugInset.scale.z = 0.77;
  var ball = sphere(room, material('#df9475'), [2.5, 0.25, 0.20], [0.25, 0.25, 0.25]);
  var ballStripe = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.025, 8, 48), palette.cream); ballStripe.position.copy(ball.position); ballStripe.rotation.x = 0.6; room.add(ballStripe);
  var character = new THREE.Group(); character.position.set(0.1, 0.055, 0.65); character.rotation.y = 0.23; scene.add(character);
  sphere(character, palette.skin, [0, 1.91, 0], [0.23, 0.34, 0.23]);
  var torso = sphere(character, palette.red, [0, 1.61, 0], [0.61, 0.66, 0.37]);
  roundedBox(character, palette.red, [0, 1.19, 0], [1.04, 0.25, 0.67], 0.11);
  [-1, 1].forEach(function (side) {
    roundedBox(character, palette.yellow, [side * 0.28, 1.0, 0], [0.49, 0.46, 0.59], 0.10);
    sphere(character, palette.skin, [side * 0.28, 0.63, 0.015], [0.18, 0.32, 0.19]);
    cylinder(character, palette.white, [side * 0.28, 0.34, 0.03], 0.18, 0.20);
    sphere(character, palette.yellow, [side * 0.30, 0.19, 0.17], [0.25, 0.15, 0.37]);
    roundedBox(character, material('#e1ad3d'), [side * 0.30, 0.095, 0.17], [0.43, 0.06, 0.61], 0.06);
  });
  var head = new THREE.Group(); head.position.set(0, 2.89, 0); character.add(head);
  sphere(head, palette.hair, [0, 0.18, -0.12], [1.015, 0.89, 0.69]);
  var faceGeometry = new THREE.SphereGeometry(1, 64, 48);
  var facePositions = faceGeometry.attributes.position;
  for (var vertex = 0; vertex < facePositions.count; vertex++) {
    var faceX = facePositions.getX(vertex), faceY = facePositions.getY(vertex), faceZ = facePositions.getZ(vertex);
    var cheekVolume = Math.exp(-Math.pow((faceY + 0.33) / 0.32, 2));
    facePositions.setXYZ(vertex, faceX * (1 + cheekVolume * 0.16), faceY, faceZ + Math.max(faceZ, 0) * cheekVolume * 0.04);
  }
  faceGeometry.computeVertexNormals();
  mesh(faceGeometry, palette.skin, head, [0, 0.05, 0.09], [1.0, 0.86, 0.77]);
  var hairCap = mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, 1.15), palette.hair, head, [0, 0.18, -0.04], [1.015, 0.9, 0.76]);
  [-1, 1].forEach(function (side) {
    sphere(head, palette.skin, [side * 1.0, -0.10, -0.015], [0.19, 0.27, 0.16]);
    sphere(head, material('#e9ac83'), [side * 1.07, -0.10, 0.10], [0.075, 0.12, 0.035]);
    sphere(head, palette.hair, [side * 0.89, 0.33, 0.26], [0.095, 0.18, 0.09]);
  });
  var eyeLeft = sphere(head, palette.black, [-0.33, 0.06, 0.836], [0.073, 0.095, 0.025]);
  var eyeRight = sphere(head, palette.black, [0.29, 0.06, 0.848], [0.073, 0.095, 0.025]);
  tube(head, palette.hair, [[-0.61, 0.34, 0.68], [-0.48, 0.44, 0.76], [-0.30, 0.44, 0.81], [-0.16, 0.36, 0.79]], 0.085);
  tube(head, palette.hair, [[0.13, 0.36, 0.79], [0.27, 0.44, 0.81], [0.45, 0.44, 0.76], [0.58, 0.34, 0.68]], 0.085);
  sphere(head, palette.skin, [0.07, -0.14, 0.87], [0.13, 0.11, 0.13]);
  var mouth = sphere(head, palette.black, [0.22, -0.43, 0.78], [0.095, 0.055, 0.028]);
  var cheekMaterial = new THREE.MeshStandardMaterial({ color: '#e8a58e', transparent: true, opacity: 0.45, roughness: 1 });
  sphere(head, cheekMaterial, [-0.71, -0.28, 0.70], [0.13, 0.065, 0.018]);
  sphere(head, cheekMaterial, [0.70, -0.28, 0.70], [0.13, 0.065, 0.018]);
  function makeArm(side) {
    var arm = new THREE.Group(); arm.position.set(side * 0.50, 1.91, 0); character.add(arm);
    sphere(arm, palette.red, [side * 0.12, -0.14, 0], [0.26, 0.31, 0.30]);
    sphere(arm, palette.skin, [side * 0.23, -0.48, 0.025], [0.145, 0.30, 0.15]);
    sphere(arm, palette.skin, [side * 0.26, -0.74, 0.065], [0.19, 0.20, 0.14]);
    for (var finger = 0; finger < 3; finger++) {
      sphere(arm, palette.skin, [side * (0.15 + finger * 0.08), -0.88, 0.08], [0.052, 0.09, 0.06]);
    }
    sphere(arm, palette.skin, [side * 0.08, -0.72, 0.12], [0.08, 0.11, 0.09]);
    return arm;
  }
  var leftArm = makeArm(-1), rightArm = makeArm(1);
  leftArm.rotation.z = -0.18; rightArm.rotation.z = 0.18;
  var targetRotation = 0.23, baseRotation = 0.23, pointerDown = false, pointerStart = 0, pointerInitial = 0, pointerY = 0;
  var animationEnabled = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var state = 'idle', greetingUntil = 0, clock = new THREE.Clock();
  function greet() {
    greetingUntil = clock.getElapsedTime() + 2.6;
    if (window.prototypeGreet) window.prototypeGreet();
  }
  canvas.addEventListener('pointerdown', function (event) {
    pointerDown = true; pointerStart = event.clientX; pointerY = event.clientY; pointerInitial = targetRotation;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', function (event) { if (pointerDown) targetRotation = pointerInitial + (event.clientX - pointerStart) * 0.009; });
  canvas.addEventListener('pointerup', function (event) {
    if (pointerDown && Math.abs(event.clientX - pointerStart) < 5 && Math.abs(event.clientY - pointerY) < 5) greet();
    pointerDown = false;
  });
  canvas.addEventListener('pointercancel', function () { pointerDown = false; });
  canvas.addEventListener('keydown', function (event) {
    if (event.key === 'ArrowLeft') { targetRotation -= 0.15; event.preventDefault(); }
    if (event.key === 'ArrowRight') { targetRotation += 0.15; event.preventDefault(); }
    if (event.key === 'Enter' || event.key === ' ') { greet(); event.preventDefault(); }
  });
  function resize() {
    var width = canvas.parentElement.clientWidth, height = canvas.parentElement.clientHeight;
    var aspect = width / height;
    camera.left = -3.5 * aspect; camera.right = 3.5 * aspect; camera.top = 3.5; camera.bottom = -3.5;
    camera.updateProjectionMatrix(); renderer.setSize(width, height, false);
  }
  new ResizeObserver(resize).observe(canvas.parentElement); resize();
  function render() {
    requestAnimationFrame(render);
    var elapsed = clock.getElapsedTime();
    var moving = animationEnabled && !document.hidden;
    character.rotation.y += (targetRotation - character.rotation.y) * 0.10;
    var wave = moving && elapsed < greetingUntil;
    head.rotation.z = moving ? Math.sin(elapsed * 1.1) * 0.025 : 0;
    head.rotation.x = moving && state === 'thinking' ? -0.10 : 0;
    character.position.y = 0.055 + (moving ? Math.sin(elapsed * 1.7) * 0.012 : 0);
    torso.scale.y = 0.66 + (moving ? Math.sin(elapsed * 1.7) * 0.007 : 0);
    leftArm.rotation.z = wave ? -2.25 + Math.sin(elapsed * 11) * 0.23 : (moving && state === 'thinking' ? -1.5 : -0.18);
    rightArm.rotation.z = moving && state === 'speaking' ? 0.7 + Math.sin(elapsed * 2.5) * 0.15 : 0.18;
    mouth.scale.y = moving && state === 'speaking' ? 0.055 + (Math.sin(elapsed * 15) + 1) * 0.035 : 0.055;
    var blink = moving && Math.sin(elapsed * 0.85) > 0.997;
    eyeLeft.scale.y = blink ? 0.018 : 0.095; eyeRight.scale.y = blink ? 0.018 : 0.095;
    renderer.render(scene, camera);
  }
  window.shinScene = {
    setState: function (value) { state = value; },
    setMotion: function (enabled) { animationEnabled = enabled; },
    reset: function () { targetRotation = baseRotation; },
    greet: greet,
    ready: true
  };
  render();
})();
