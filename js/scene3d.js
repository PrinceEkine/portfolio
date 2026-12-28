// Persistent Three.js background: a rigged character typing at a desk.
// This is a progressive enhancement behind the page content:
// - desktop only (hidden <= 900px where layout/content matter more)
// - skipped for reduced motion, Save-Data and slow connections
// - starts after page load during idle time, renders at ~33fps, pauses when hidden
// - fails silently (the canvas stays hidden) if WebGL or assets are unavailable.

const sceneWrap = document.getElementById("scene3d-wrap");
const sceneCanvas = document.getElementById("scene3d-canvas");

function shouldLoadScene() {
    if (!sceneWrap || !sceneCanvas) return false;
    if (!window.matchMedia("(min-width: 901px)").matches) return false;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;

    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (connection) {
        if (connection.saveData) return false;
        if (/^(slow-2g|2g|3g)$/.test(connection.effectiveType || "")) return false;
    }
    return true;
}

if (shouldLoadScene()) {
    let started = false;

    const start = () => {
        if (started) return;
        started = true;
        initSceneBackground().catch((error) => {
            if (sceneWrap) sceneWrap.classList.add("scene3d-failed");
            console.warn("3D background unavailable:", error);
        });
    };

    const schedule =
        typeof window.requestIdleCallback === "function"
            ? (fn) => window.requestIdleCallback(fn, { timeout: 1800 })
            : (fn) => setTimeout(fn, 900);

    if (document.readyState === "complete") {
        schedule(start);
    } else {
        window.addEventListener("load", () => schedule(start), { once: true });
    }
}

async function initSceneBackground() {
    const [THREE, { OBJLoader }, { FBXLoader }] = await Promise.all([
        import("three"),
        import("three/addons/loaders/OBJLoader.js"),
        import("three/addons/loaders/FBXLoader.js")
    ]);

    const PALETTE = {
        ember: 0xff5a36,
        amber: 0xffb35c,
        gold: 0xffd193,
        emberDark: 0x8f2711,
        charcoal: 0x1a1b1e,
        deskTop: 0x6b2a1c,
        deskBottom: 0x121316
    };

    const THEMES = {
        dark: {
            bg: 0x0b0c0d,
            fogNear: 8.5,
            fogFar: 17,
            ambient: 0x5a2a1a,
            ambientIntensity: 1.8,
            key: 2.9,
            rim: 2.6,
            fill: 1.2,
            exposure: 1.05
        },
        light: {
            bg: 0xf3f0e9,
            fogNear: 8.5,
            fogFar: 17,
            ambient: 0xffe3d1,
            ambientIntensity: 2.7,
            key: 2.5,
            rim: 1.5,
            fill: 0.8,
            exposure: 1.0
        }
    };

    const isLight = () => document.body.classList.contains("light");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const scene = new THREE.Scene();
    const initialTheme = isLight() ? THEMES.light : THEMES.dark;
    scene.background = new THREE.Color(initialTheme.bg);
    scene.fog = new THREE.Fog(initialTheme.bg, initialTheme.fogNear, initialTheme.fogFar);

    const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 100);

    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({
            canvas: sceneCanvas,
            antialias: true,
            alpha: false,
            powerPreference: "high-performance"
        });
    } catch (error) {
        throw new Error("WebGL is not available");
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = initialTheme.exposure;

    const ambientLight = new THREE.AmbientLight(initialTheme.ambient, initialTheme.ambientIntensity);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(PALETTE.gold, initialTheme.key);
    keyLight.position.set(-2, 3.2, -2.8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(PALETTE.ember, initialTheme.rim);
    rimLight.position.set(2, 2.2, 2.5);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(PALETTE.amber, initialTheme.fill, 10);
    fillLight.position.set(-0.5, 1.3, -1.6);
    scene.add(fillLight);

    function applyGradientMaterial(object, topColor, bottomColor, emissiveIntensity) {
        object.traverse((child) => {
            if (!child.isMesh) return;
            const geom = child.geometry;
            geom.computeBoundingBox();
            const { min, max } = geom.boundingBox;
            const range = Math.max(max.y - min.y, 1e-6);
            const position = geom.attributes.position;
            const colors = new Float32Array(position.count * 3);
            const top = new THREE.Color(topColor);
            const bottom = new THREE.Color(bottomColor);
            const temp = new THREE.Color();
            for (let i = 0; i < position.count; i++) {
                const t = (position.getY(i) - min.y) / range;
                temp.copy(bottom).lerp(top, t);
                colors[i * 3] = temp.r;
                colors[i * 3 + 1] = temp.g;
                colors[i * 3 + 2] = temp.b;
            }
            geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
            child.material = new THREE.MeshStandardMaterial({
                vertexColors: true,
                metalness: 0.32,
                roughness: 0.52,
                emissive: new THREE.Color(bottomColor).lerp(new THREE.Color(topColor), 0.5),
                emissiveIntensity
            });
            child.castShadow = false;
            child.receiveShadow = false;
        });
    }

    const objLoader = new OBJLoader();
    const fbxLoader = new FBXLoader();

    const loadOBJ = (url) =>
        new Promise((resolve, reject) => {
            objLoader.load(url, resolve, undefined, reject);
        });
    const loadFBX = (url) =>
        new Promise((resolve, reject) => {
            fbxLoader.load(url, resolve, undefined, reject);
        });

    const [desk, character] = await Promise.all([
        loadOBJ("images/avatar/desk-chair.obj"),
        loadFBX("images/avatar/typing.fbx")
    ]);

    applyGradientMaterial(desk, PALETTE.deskTop, PALETTE.deskBottom, 0.22);
    desk.position.set(0, 0, 0);
    scene.add(desk);

    applyGradientMaterial(character, PALETTE.gold, PALETTE.emberDark, 0.5);
    character.position.set(0, 0, 0.55);
    character.rotation.y = Math.PI;
    scene.add(character);

    let mixer = null;
    if (character.animations && character.animations.length) {
        mixer = new THREE.AnimationMixer(character);
        mixer.clipAction(character.animations[0]).play();
    }

    // Camera framings per section (kept on the visible side of the model).
    const angles = {
        hero: { pos: [-1.25, 1.62, -1.95], look: [0.1, 1.18, 0.4] },
        projects: { pos: [-2.15, 2.0, -2.7], look: [0.1, 1.18, 0.3] },
        about: { pos: [-0.7, 1.55, -1.15], look: [0.05, 1.3, 0.3] },
        experience: { pos: [-1.95, 1.45, -0.9], look: [0.2, 1.1, 0.4] },
        skills: { pos: [-0.95, 1.25, -1.4], look: [0.1, 0.98, 0.35] },
        contact: { pos: [-1.55, 1.7, -2.25], look: [0.05, 1.18, 0.35] }
    };

    let currentSectionId = "hero";
    if ("IntersectionObserver" in window) {
        const sectionObserver = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) currentSectionId = entry.target.id;
                });
            },
            { rootMargin: "-45% 0px -45% 0px", threshold: 0 }
        );
        document.querySelectorAll("main section[id]").forEach((section) => sectionObserver.observe(section));
    }

    const currentPos = new THREE.Vector3(...angles.hero.pos);
    const currentLook = new THREE.Vector3(...angles.hero.look);
    const targetPos = new THREE.Vector3(...angles.hero.pos);
    const targetLook = new THREE.Vector3(...angles.hero.look);

    // Swap to the lighter content scrim once the hero scrolls away so the
    // scene stays visible behind the sections below.
    const heroSection = document.getElementById("hero");
    const updateDim = () => {
        if (!sceneWrap) return;
        const heroHeight = heroSection ? heroSection.offsetHeight : window.innerHeight;
        const threshold = Math.min(Math.max(heroHeight * 0.5, window.innerHeight * 0.42), 520);
        sceneWrap.classList.toggle("scene-below-hero", window.scrollY > threshold);
    };
    window.addEventListener("scroll", updateDim, { passive: true });
    updateDim();

    let themeTarget = initialTheme;
    const currentBg = new THREE.Color(initialTheme.bg);
    const currentAmbient = new THREE.Color(initialTheme.ambient);

    new MutationObserver(() => {
        themeTarget = isLight() ? THEMES.light : THEMES.dark;
    }).observe(document.body, { attributes: true, attributeFilter: ["class"] });

    const clock = new THREE.Clock();
    let lastRender = 0;

    function animate(now) {
        requestAnimationFrame(animate);
        if (document.hidden) return;
        // ~33fps is plenty for an ambient background and saves battery/GPU.
        if (now - lastRender < 30) return;
        const delta = Math.min(clock.getDelta(), 0.1);
        lastRender = now;

        if (mixer) mixer.update(delta);

        const angle = angles[currentSectionId] || angles.hero;
        targetPos.set(...angle.pos);
        targetLook.set(...angle.look);
        currentPos.lerp(targetPos, 0.035);
        currentLook.lerp(targetLook, 0.035);

        const moveX = currentPos.x - targetPos.x;
        const moveZ = currentPos.z - targetPos.z;
        const drift = reducedMotion ? 0 : Math.sin(now * 0.00016) * 0.05;
        camera.position.set(currentPos.x + drift, currentPos.y + Math.sin(now * 0.00021) * 0.025, currentPos.z);
        camera.lookAt(currentLook);

        currentBg.lerp(new THREE.Color(themeTarget.bg), 0.05);
        currentAmbient.lerp(new THREE.Color(themeTarget.ambient), 0.05);
        scene.background.copy(currentBg);
        scene.fog.color.copy(currentBg);
        scene.fog.near += (themeTarget.fogNear - scene.fog.near) * 0.05;
        scene.fog.far += (themeTarget.fogFar - scene.fog.far) * 0.05;
        ambientLight.color.copy(currentAmbient);
        ambientLight.intensity += (themeTarget.ambientIntensity - ambientLight.intensity) * 0.05;
        keyLight.intensity += (themeTarget.key - keyLight.intensity) * 0.05;
        rimLight.intensity += (themeTarget.rim - rimLight.intensity) * 0.05;
        fillLight.intensity += (themeTarget.fill - fillLight.intensity) * 0.05;
        renderer.toneMappingExposure += (themeTarget.exposure - renderer.toneMappingExposure) * 0.05;

        renderer.render(scene, camera);

        if (!sceneWrap.classList.contains("is-ready")) {
            sceneWrap.classList.add("is-ready");
        }
    }

    const onResize = () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.setSize(window.innerWidth, window.innerHeight, false);
    };
    window.addEventListener("resize", onResize, { passive: true });

    // Initial render before revealing the canvas avoids a blank frame flash.
    camera.position.copy(currentPos);
    camera.lookAt(currentLook);
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
}
