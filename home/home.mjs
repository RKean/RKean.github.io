const house = document.querySelector('#house');
const poster = document.querySelector('#poster');
const launch = document.querySelector('#launch');
const status = document.querySelector('#status');
const full = document.querySelector('#fullscreen');
const frame = document.querySelector('.experience');
const buttons = [...document.querySelectorAll('[data-view]')];
const views = {
  overview: ['4.19m 0.75m -5.55m','32deg 40deg 24m','37deg'],
  plan: ['4.19m 0.4m -5.55m','0deg 0deg 25m','38deg'],
  living: ['6.72m 0.91m -6.60m','173deg 72deg 3.4m','56deg'],
  kitchen: ['6.43m 1.03m -1.28m','171deg 72deg 2.65m','58deg'],
  bedroom: ['1.4m 0.85m -7.85m','6deg 73deg 2.58m','55deg'],
};
let starting = false;
let ready = false;
let slow;
let ceiling;
let ceilingColor;
let ceilingMode;
const motion = matchMedia('(prefers-reduced-motion: reduce)');
function setView(key) {
  const [target, orbit, fov] = views[key];
  if (ceiling) {
    const hide = key === 'overview' || key === 'plan';
    ceiling.setAlphaMode(hide ? 'BLEND' : ceilingMode);
    ceiling.pbrMetallicRoughness.setBaseColorFactor(hide ? [...ceilingColor.slice(0, 3), 0] : ceilingColor);
  }
  house.cameraTarget = target;
  house.cameraOrbit = orbit;
  house.fieldOfView = fov;
  if (motion.matches || !ready) house.jumpCameraToGoal();
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.view === key));
}
function failed() {
  clearTimeout(slow);
  starting = ready = false;
  house.hidden = true;
  house.removeAttribute('src');
  poster.hidden = false;
  launch.hidden = false;
  launch.disabled = false;
  launch.textContent = 'Retry 3D';
  status.textContent = 'The 3D model couldn’t open. You can still view the preview.';
  full.hidden = true;
  for (const button of buttons) button.disabled = true;
}
house.addEventListener('load', () => {
  if (!starting) return;
  clearTimeout(slow);
  starting = false;
  ceiling = house.model.getMaterialByName('Paint_Ceiling');
  ceilingColor = ceiling?.pbrMetallicRoughness.baseColorFactor.slice();
  ceilingMode = ceiling?.getAlphaMode();
  setView('overview');
  ready = true;
  poster.hidden = true;
  launch.hidden = true;
  status.textContent = '';
  full.hidden = !document.fullscreenEnabled;
  for (const button of buttons) button.disabled = false;
  house.focus({ preventScroll: true });
});
house.addEventListener('error', failed);
let last = -1;
house.addEventListener('progress', ({ detail }) => {
  if (!starting || !Number.isFinite(detail.totalProgress)) return;
  const percent = Math.floor(detail.totalProgress * 20) * 5;
  if (percent === last) return;
  last = percent;
  status.textContent = percent >= 100 ? 'Preparing the 3D view…' : `Loading 3D model… ${percent}%`;
});
launch.addEventListener('click', async () => {
  if (starting || ready) return;
  starting = true; last = -1;
  launch.disabled = true;
  status.textContent = 'Starting 3D…';
  slow = setTimeout(() => { if (starting) status.textContent = 'Still loading the detailed model…'; }, 20000);
  try {
    if (!customElements.get('model-viewer')) {
      await import('./viewer.min.js');
      const Viewer = await customElements.whenDefined('model-viewer');
      Viewer.meshoptDecoderLocation = new URL('./meshopt_decoder.js', import.meta.url).href;
    }
    house.hidden = false;
    house.src = new URL('./typeb-v5.glb', import.meta.url).href;
  } catch {
    failed();
  }
});
for (const button of buttons) button.addEventListener('click', () => setView(button.dataset.view));
full.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await frame.requestFullscreen();
  } catch {
    status.textContent = 'Full screen isn’t available in this browser.';
  }
});
document.addEventListener('fullscreenchange', () => {
  full.setAttribute('aria-label', document.fullscreenElement ? 'Exit full screen' : 'Enter full screen');
});
