"use strict";
(() => {
  const find = (selector, parent = document) => parent.querySelector(selector);
  const findAll = selector => [...document.querySelectorAll(selector)];
  const root = document.documentElement;
  root.classList.add("js");

  /** Calls `tell` with true or false when an element comes into view or leaves it. */
  const watch = (element, tell, options) =>
    new IntersectionObserver(entries => tell(entries.at(-1).isIntersecting), options).observe(element);

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = reducedMotion.matches;
  const moving = () => !paused && !document.hidden;

  // ---------------------------------------------------------------- Scenes
  // A scene is one fixed picture of palette numbers. Only the palette moves.

  const tallWindow = matchMedia("(max-aspect-ratio: 4/5)");
  const pictures = {};

  const loadScript = src =>
    new Promise((done, failed) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = done;
      script.onerror = failed;
      document.head.append(script);
    });

  async function readPicture(name) {
    await loadScript(`scene/${name}.js`);
    const { w, h, pal, cycles, data } = window.SCENE[name];
    const packed = Uint8Array.from(atob(data), c => c.charCodeAt(0));
    const unpacked = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    const pixels = new Uint8Array(await new Response(unpacked).arrayBuffer());
    const colors = pal.map(([r, g, b]) => 0xff000000 | (b << 16) | (g << 8) | r);
    return { w, h, pixels, colors, cycles };
  }

  function makeScene(canvas) {
    const pictureName = () =>
      canvas.dataset.scene !== "falls" ? canvas.dataset.scene : tallWindow.matches ? "tall" : "wide";
    let picture, context, image, output;
    let visible = false;
    let clock = 0;

    function paint() {
      const palette = Uint32Array.from(picture.colors);
      for (const { lo, n, rate } of picture.cycles) {
        const shift = Math.floor(clock * rate) % n;
        for (let i = 0; i < n; i++) palette[lo + ((i + shift) % n)] = picture.colors[lo + i];
      }
      const { pixels } = picture;
      for (let i = 0; i < pixels.length; i++) output[i] = palette[pixels[i]];
      context.putImageData(image, 0, 0);
    }

    async function start() {
      const name = pictureName();
      try {
        const loaded = await (pictures[name] ??= readPicture(name));
        if (name !== pictureName()) return; // the window has changed its shape in the meantime
        picture = loaded;
        canvas.width = picture.w;
        canvas.height = picture.h;
        context = canvas.getContext("2d");
        image = context.createImageData(picture.w, picture.h);
        output = new Uint32Array(image.data.buffer);
        paint();
        canvas.classList.add("on");
      } catch (error) {
        console.warn(`The still picture stays, because the scene "${name}" can't be shown.`, error);
      }
    }

    watch(canvas, seen => (visible = seen));
    watch(canvas, near => near && !picture && start(), { rootMargin: "200px" });
    if (canvas.dataset.scene === "falls") tallWindow.addEventListener("change", start);

    return seconds => {
      if (!picture || !visible) return;
      clock += seconds;
      paint();
    };
  }

  const scenes = findAll("canvas[data-scene]").map(makeScene);
  let lastFrame = 0;
  requestAnimationFrame(function tick(now) {
    const seconds = (now - lastFrame) / 1000;
    // About 30 pictures a second, on every screen
    if (seconds > 0.024) {
      lastFrame = now;
      if (moving()) scenes.forEach(step => step(Math.min(seconds, 0.1)));
    }
    requestAnimationFrame(tick);
  });

  // ---------------------------------------------------------------- Snip
  // Each move is a list of pictures, with the milliseconds that each one stays.

  const breathe = [
    ["back", 900],
    ["back-breathe", 500],
  ];
  const snap = [
    ["half", 80],
    ["snip", 120],
    ["half", 80],
  ];
  const moves = {
    back: [
      ...breathe,
      ...breathe,
      ...breathe,
      ["front", 500],
      ["blink", 130],
      ["front", 300],
      ["wave", 1400],
      ["front", 600],
      ...snap,
      ["front", 400],
    ],
    idle: [
      ["front", 900],
      ["breathe", 500],
      ["front", 700],
      ["blink", 130],
      ["front", 900],
      ["look-left", 600],
      ["look-right", 600],
      ["front", 500],
      ["half", 80],
      ["snip", 110],
      ["half", 80],
    ],
    snip: [...snap, ["front", 160], ...snap, ["front", 500]],
    cut: [
      ["cut-before", 700],
      ["half", 70],
      ["cut-after", 1800],
    ],
    wave: [
      ["wave", 1200],
      ["front", 600],
    ],
    hello: [
      ["wave", 1300],
      ["front", 900],
      ["blink", 130],
      ["front", 700],
    ],
    look: [
      ["look-left", 600],
      ["look-right", 600],
    ],
  };
  // Loads every picture once, so Snip never flickers
  for (const pose of new Set(
    Object.values(moves)
      .flat()
      .map(([pose]) => pose),
  ))
    new Image().src = `art/${pose}.png`;

  const actors = [];
  /** Snip repeats its usual move, and plays another one in between when it is asked to. */
  function makeActor(image, usual) {
    let move = moves[usual];
    let at = 0;
    let visible = false;
    let timer;

    const show = pose => {
      if (!image.src.endsWith(`/${pose}.png`)) image.src = `art/${pose}.png`;
    };
    function next() {
      clearTimeout(timer);
      if (!visible || !moving()) return;
      if (at >= move.length) {
        move = moves[usual];
        at = 0;
      }
      const [pose, time] = move[at++];
      show(pose);
      timer = setTimeout(next, time);
    }
    function play(name) {
      if (paused) return;
      move = moves[name];
      at = 0;
      next();
    }

    watch(image, seen => {
      visible = seen;
      next();
    });
    const actor = { show, play, next };
    actors.push(actor);
    return actor;
  }

  const heroSnip = makeActor(find(".hero .snip"), "back");
  const endSnip = makeActor(find(".end .snip"), "hello");
  const stageSnip = makeActor(find(".actor"), "idle");
  makeActor(find(".perch > img"), "idle");
  document.addEventListener("visibilitychange", () => actors.forEach(actor => actor.next()));

  // ---------------------------------------------------------------- The six steps

  const stage = find(".stage");
  const stepButtons = findAll(".steps button");
  const stepMoves = ["idle", "look", "look", "cut", "snip", "wave"];
  const stepPoses = ["front", "look-left", "front", "cut-after", "front", "wave"];
  const smallPhone = matchMedia("(max-width: 640px)");
  let step = 0;
  let stageVisible = false;

  function showStep(number) {
    step = number;
    stage.dataset.step = number;
    stepButtons.forEach((button, i) => {
      if (i === number) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });
    if (paused) stageSnip.show(stepPoses[number]);
    else stageSnip.play(stepMoves[number]);
  }

  // A small phone shows one text at a time, so the steps wait for a tap there.
  const stepTimer = setInterval(() => {
    if (stageVisible && moving() && !smallPhone.matches) showStep((step + 1) % stepButtons.length);
  }, 3600);
  stepButtons.forEach((button, i) => {
    button.onclick = () => {
      clearInterval(stepTimer);
      showStep(i);
    };
  });
  watch(stage, seen => (stageVisible = seen), { threshold: 0.5 });
  showStep(0);

  // ---------------------------------------------------------------- The run types itself

  const terminal = find(".term");
  const lines = findAll(".term .ln");
  // The first command, a pause, the report, then the second command and what it prints
  lines.forEach((line, i) => {
    const fromEnd = lines.length - 1 - i;
    const seconds = i === 0 ? 0.3 : fromEnd === 0 ? 4.3 : fromEnd === 1 ? 3.6 : 1.09 + 0.09 * i;
    line.style.animationDelay = `${seconds.toFixed(2)}s`;
  });

  function typeRun() {
    terminal.classList.remove("play");
    void terminal.offsetWidth; // the browser has to notice the change, or the animation doesn't start again
    if (!paused) terminal.classList.add("play");
  }

  let typed = false;
  watch(
    terminal,
    seen => {
      if (!seen || typed) return;
      typed = true;
      typeRun();
    },
    { threshold: 0.25 },
  );
  find(".again").onclick = typeRun;

  // ---------------------------------------------------------------- Pause

  const pauseButton = find(".pause");

  function setPaused(value) {
    paused = value;
    pauseButton.textContent = paused ? "Play motion" : "Pause motion";
    root.classList.toggle("still", paused);
    actors.forEach(actor => actor.next());
    if (!paused) return;
    heroSnip.show("back");
    endSnip.show("wave");
    stageSnip.show(stepPoses[step]);
    terminal.classList.remove("play");
  }

  pauseButton.onclick = () => setPaused(!paused);
  reducedMotion.addEventListener("change", () => setPaused(reducedMotion.matches));
  setPaused(paused);

  // ---------------------------------------------------------------- Smooth scrolling
  // The page glides to where the wheel sent it. Keys, the scrollbar, touch and links stay with the browser.

  let gliding = false;
  let target = 0;
  let position = 0; // with the part of a pixel that the browser rounds away
  let lastGlide = 0;
  const stopGlide = () => (gliding = false);

  function glide(now) {
    if (!gliding) return;
    // Something else has moved the page, such as the scrollbar
    if (Math.abs(scrollY - position) > 2) return stopGlide();
    const seconds = Math.max(0, Math.min(0.05, (now - lastGlide) / 1000));
    const left = target - position;
    lastGlide = now;
    position = Math.abs(left) < 0.5 ? target : position + left * (1 - Math.exp(-11 * seconds));
    scrollTo({ top: position, behavior: "instant" });
    if (position === target) stopGlide();
    else requestAnimationFrame(glide);
  }

  function onWheel(event) {
    const zoomOrSideways =
      event.ctrlKey || event.metaKey || event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY);
    if (paused || zoomOrSideways) return;
    event.preventDefault();
    if (!gliding) {
      if (Math.abs(scrollY - position) >= 1) position = scrollY;
      target = position;
    }
    const unit =
      event.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? 32
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? innerHeight
          : 1;
    target = Math.max(0, Math.min(root.scrollHeight - innerHeight, target + event.deltaY * unit));
    if (gliding) return;
    gliding = true;
    lastGlide = performance.now();
    requestAnimationFrame(glide);
  }

  addEventListener("wheel", onWheel, { passive: false });
  for (const input of ["keydown", "pointerdown", "touchstart"]) addEventListener(input, stopGlide, { passive: true });

  // ---------------------------------------------------------------- Copy buttons

  const status = find(".status");
  for (const button of findAll(".copy")) {
    const label = button.textContent;
    const source = button.dataset.from ? document.getElementById(button.dataset.from) : button.closest(".win, .code");
    button.onclick = async () => {
      let result = "Copied";
      try {
        await navigator.clipboard.writeText(find("pre", source).textContent.trim() + "\n");
      } catch {
        result = "Select and copy by hand";
      }
      button.textContent = result;
      status.textContent = result;
      if (button.closest(".hero")) heroSnip.play("snip");
      setTimeout(() => {
        button.textContent = label;
        status.textContent = "";
      }, 1600);
    };
  }

  // ---------------------------------------------------------------- Tabs of the install commands

  const tabs = findAll("[role=tab]");

  function openTab(tab) {
    for (const other of tabs) {
      const open = other === tab;
      other.setAttribute("aria-selected", open);
      other.tabIndex = open ? 0 : -1;
      document.getElementById(other.getAttribute("aria-controls")).hidden = !open;
    }
  }

  tabs.forEach((tab, i) => {
    tab.onclick = () => openTab(tab);
    tab.onkeydown = event => {
      const direction = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!direction) return;
      event.preventDefault();
      const neighbor = tabs[(i + direction + tabs.length) % tabs.length];
      openTab(neighbor);
      neighbor.focus();
    };
  });
  openTab(tabs[0]);

  // ---------------------------------------------------------------- Menu of narrow windows

  const menu = find("#menu");
  const menuButton = find(".burger");
  const menuIsOpen = () => menu.classList.contains("open");

  function openMenu(open) {
    menu.classList.toggle("open", open);
    menuButton.setAttribute("aria-expanded", open);
    menuButton.textContent = open ? "Close" : "Menu";
  }

  menuButton.onclick = () => openMenu(!menuIsOpen());
  menu.onclick = () => openMenu(false);
  addEventListener("keydown", event => {
    if (event.key !== "Escape" || !menuIsOpen()) return;
    openMenu(false);
    menuButton.focus();
  });
})();
