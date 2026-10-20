// Wait for DOM to load
document.addEventListener("DOMContentLoaded", async () => {
  // 1. Initialize PixiJS
  const app = new PIXI.Application();
  
  // Await the init method (PixiJS v8 architecture)
  await app.init({
    width: window.innerWidth,
    height: window.innerHeight,
    backgroundColor: 0x0a0a0f,
    resizeTo: window,
    antialias: true
  });

  // Append canvas to DOM and set id
  app.canvas.id = "pixi-canvas";
  document.body.prepend(app.canvas);

  // 2. Set up Starfield Parallax Layers
  // Three layers: deep background, middle, foreground
  const starLayers = [
    { container: new PIXI.Container(), count: 200, size: 0.8, alpha: 0.3, speed: 0.1 },
    { container: new PIXI.Container(), count: 150, size: 1.5, alpha: 0.6, speed: 0.3 },
    { container: new PIXI.Container(), count: 100, size: 2.2, alpha: 0.9, speed: 0.6 }
  ];

  // Helper function to draw a star
  const createStar = (size, alpha) => {
    const star = new PIXI.Graphics();
    star.circle(0, 0, size);
    star.fill({ color: 0xffffff, alpha: alpha });
    // Random blueish/white tint
    if (Math.random() > 0.7) {
      star.tint = 0xabcdef;
    }
    return star;
  };

  starLayers.forEach(layer => {
    app.stage.addChild(layer.container);
    for (let i = 0; i < layer.count; i++) {
      const star = createStar(layer.size, layer.alpha);
      star.x = Math.random() * window.innerWidth;
      // Spread stars out vertically to allow for scroll parallax seamlessly
      star.y = (Math.random() * 3 - 1) * window.innerHeight; 
      layer.container.addChild(star);
    }
  });

  // 3. Create Nebula effect with BlurFilter
  const nebulaContainer = new PIXI.Container();
  app.stage.addChild(nebulaContainer);

  const blurFilter = new PIXI.BlurFilter();
  blurFilter.blur = 80;
  nebulaContainer.filters = [blurFilter];

  const createNebula = (color, x, y, size) => {
    const orb = new PIXI.Graphics();
    orb.circle(0, 0, size);
    orb.fill({ color });
    orb.x = x;
    orb.y = y;
    nebulaContainer.addChild(orb);
    return orb;
  };

  const nebula1 = createNebula(0x3a1c71, window.innerWidth * 0.2, window.innerHeight * 0.3, 200);
  const nebula2 = createNebula(0x0f5298, window.innerWidth * 0.8, window.innerHeight * 0.7, 250);

  // Slow drift for nebulas
  app.ticker.add((ticker) => {
    const time = performance.now() * 0.0005;
    nebula1.x += Math.sin(time) * 0.5 * ticker.deltaTime;
    nebula1.y += Math.cos(time) * 0.3 * ticker.deltaTime;
    nebula2.x += Math.cos(time * 0.8) * 0.4 * ticker.deltaTime;
    nebula2.y += Math.sin(time * 0.9) * 0.6 * ticker.deltaTime;
  });

  // 4. Hero Pulse Star
  const heroStar = new PIXI.Graphics();
  heroStar.circle(0, 0, 40);
  heroStar.fill({ color: 0xffffff });
  const heroGlowFilter = new PIXI.BlurFilter();
  heroGlowFilter.blur = 20;
  heroStar.filters = [heroGlowFilter];
  heroStar.x = window.innerWidth / 2;
  heroStar.y = window.innerHeight * 0.3;
  app.stage.addChild(heroStar);

  // Animate hero star pulse via GSAP
  gsap.to(heroStar.scale, {
    x: 1.2,
    y: 1.2,
    duration: 2,
    repeat: -1,
    yoyo: true,
    ease: "sine.inOut"
  });
  
  gsap.to(heroStar, {
    alpha: 0.6,
    duration: 2,
    repeat: -1,
    yoyo: true,
    ease: "sine.inOut"
  });

  // Optional: Add a ripple circle that reveals on button hover
  const ripple = new PIXI.Graphics();
  ripple.circle(0, 0, 100);
  ripple.fill({ color: 0x5e6ad2, alpha: 0.3 });
  ripple.scale.set(0);
  ripple.x = window.innerWidth / 2;
  ripple.y = window.innerHeight / 2;
  const rippleBlur = new PIXI.BlurFilter();
  rippleBlur.blur = 30;
  ripple.filters = [rippleBlur];
  app.stage.addChild(ripple);

  // 5. GSAP Custom Cursor
  gsap.set("#custom-cursor", { xPercent: -50, yPercent: -50 });
  const xTo = gsap.quickTo("#custom-cursor", "x", { duration: 0.3, ease: "power3" });
  const yTo = gsap.quickTo("#custom-cursor", "y", { duration: 0.3, ease: "power3" });

  window.addEventListener("mousemove", (e) => {
    xTo(e.clientX);
    yTo(e.clientY);
  });

  // Hover effect over buttons
  const buttons = document.querySelectorAll(".cta-button");
  buttons.forEach(btn => {
    btn.addEventListener("mouseenter", () => {
      gsap.to("#custom-cursor", { scale: 2, backgroundColor: "rgba(94, 106, 210, 0.8)", duration: 0.2 });
      // Trigger canvas ripple
      const rect = btn.getBoundingClientRect();
      ripple.x = rect.left + rect.width / 2;
      ripple.y = rect.top + rect.height / 2;
      gsap.fromTo(ripple.scale, { x: 0, y: 0 }, { x: 2, y: 2, duration: 1, ease: "power2.out" });
      gsap.fromTo(ripple, { alpha: 0.5 }, { alpha: 0, duration: 1, ease: "power2.out" });
    });
    btn.addEventListener("mouseleave", () => {
      gsap.to("#custom-cursor", { scale: 1, backgroundColor: "white", duration: 0.2 });
    });
  });

  // 6. Split Text for Hero Title
  const heroTitle = document.querySelector(".hero-title");
  const textChars = heroTitle.innerText.split("");
  heroTitle.innerHTML = "";
  textChars.forEach(char => {
    const spanWrapper = document.createElement("span");
    spanWrapper.className = "split-chars";
    const spanChar = document.createElement("span");
    spanChar.className = "char";
    spanChar.innerText = char === " " ? "\u00A0" : char;
    spanWrapper.appendChild(spanChar);
    heroTitle.appendChild(spanWrapper);
  });

  // 7. Initial Load Animation Timeline
  const tl = gsap.timeline();
  // Canvas fade-in
  tl.fromTo(app.canvas, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "power2.inOut" })
    // Title stagger
    .to(".char", { y: "0%", opacity: 1, duration: 0.8, stagger: 0.05, ease: "back.out(1.7)" }, "-=0.2")
    // Subtext fade in
    .to(".hero-subtext", { opacity: 1, duration: 0.8 }, "-=0.4")
    // Button pop in
    .to(".hero-cta", { opacity: 1, scale: 1, duration: 0.6, ease: "back.out(2)" }, "-=0.4");

  // 8. GSAP ScrollTriggers
  gsap.registerPlugin(ScrollTrigger);

  // Parallax star layers
  starLayers.forEach(layer => {
    gsap.to(layer.container, {
      y: () => -window.innerHeight * layer.speed,
      ease: "none",
      scrollTrigger: {
        trigger: "body",
        start: "top top",
        end: "bottom top",
        scrub: true
      }
    });
  });

  // Features Cards Scroll Reveal
  gsap.to(".feature-card", {
    y: 0,
    opacity: 1,
    duration: 0.8,
    stagger: 0.2,
    ease: "power2.out",
    scrollTrigger: {
      trigger: ".features",
      start: "top 70%",
    }
  });

  // Footer Wipe Reveal
  gsap.to(".footer-text", {
    clipPath: "polygon(0 0, 100% 0, 100% 100%, 0 100%)",
    duration: 1.2,
    ease: "power3.inOut",
    scrollTrigger: {
      trigger: ".footer-cta",
      start: "top 80%",
    }
  });

  gsap.to(".footer-btn-wrapper", {
    opacity: 1,
    duration: 0.8,
    delay: 0.5,
    ease: "power2.out",
    scrollTrigger: {
      trigger: ".footer-cta",
      start: "top 80%",
    }
  });

  // Handle Resize
  window.addEventListener("resize", () => {
    // Re-center hero star
    heroStar.x = window.innerWidth / 2;
    heroStar.y = window.innerHeight * 0.3;
  });
});
