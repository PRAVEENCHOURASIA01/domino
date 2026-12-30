import './film.css';

// People arrive here by choosing to watch, so start by itself unless they prefer less motion.
// A browser may refuse, and then the play button is there.
const video = document.querySelector('video');
if (video && !matchMedia('(prefers-reduced-motion: reduce)').matches) video.play().catch(() => undefined);
