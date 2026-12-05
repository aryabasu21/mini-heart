import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  Check,
  ChevronRight,
  Cloud,
  Flower2,
  Gamepad2,
  Heart,
  LockKeyhole,
  Mail,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  WandSparkles,
} from "lucide-react";
import { animate, createTimeline, stagger } from "animejs";
import {
  careThemes,
  content,
  getProtectedMediaUrl,
  type CareTheme,
  type FocusTrack,
} from "./content/config";

const apiUrl = (
  import.meta.env.PROD
    ? ""
    : (import.meta.env.VITE_API_URL ?? "")
).replace(/\/+$/, "");
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type UnlockLocation = {
  latitude: number;
  longitude: number;
  accuracy: number;
  altitude: number | null;
  timestamp: number;
};

function getUnlockLocation(): Promise<UnlockLocation | null> {
  if (!window.isSecureContext || !navigator.geolocation) return Promise.resolve(null);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (location: UnlockLocation | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      resolve(location);
    };
    const timeout = window.setTimeout(() => finish(null), 20000);

    try {
      navigator.geolocation.getCurrentPosition(
        ({ coords, timestamp }) => finish({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
          altitude: coords.altitude,
          timestamp,
        }),
        () => finish(null),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
      );
    } catch {
      finish(null);
    }
  });
}

const memoryCaptions = [
  "a little joy, caught in the wild",
  "one of those lovely little moments",
  "soft light and a softer smile",
  "proof that good days find us",
  "a tiny memory worth keeping",
  "this one made the day brighter",
  "a sweet pause in the middle of everything",
  "just a little bit of lovely",
];

function captionForMemory(path: string, index: number) {
  let hash = index;
  for (const character of path)
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return memoryCaptions[hash % memoryCaptions.length];
}

function App() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(
    null,
  );
  const [showInstallPrompt, setShowInstallPrompt] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [viewerName, setViewerName] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const unlockInFlight = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.55);
  const [focusTrack, setFocusTrack] = useState<FocusTrack | null>(null);
  const [careTheme, setCareTheme] = useState<CareTheme>(content.careTheme);
  const backgroundAudio = useRef<HTMLAudioElement>(null);
  const focusAudio = useRef<HTMLAudioElement>(null);
  const handleFocus = useCallback(
    (track: FocusTrack | null) => setFocusTrack(track),
    [],
  );

  useEffect(() => {
    if (window.matchMedia("(display-mode: standalone)").matches) return;
    const revealPrompt = () => {
      setShowInstallPrompt(true);
    };
    const handleInstallAvailable = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
      revealPrompt();
    };
    const handleInstalled = () => {
      setInstallPrompt(null);
      setShowInstallPrompt(false);
    };
    window.addEventListener("beforeinstallprompt", handleInstallAvailable);
    window.addEventListener("appinstalled", handleInstalled);
    const timer = window.setTimeout(revealPrompt, 3500);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallAvailable);
      window.removeEventListener("appinstalled", handleInstalled);
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!showInstallPrompt || !window.matchMedia("(max-width: 760px)").matches)
      return;
    const dismissTimer = window.setTimeout(
      () => setShowInstallPrompt(false),
      18000,
    );
    return () => window.clearTimeout(dismissTimer);
  }, [showInstallPrompt]);

  const installApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
    setShowInstallPrompt(false);
  };

  const playBackground = async () => {
    try {
      const audio = backgroundAudio.current;
      if (!audio) return;
      await audio.play();
    } catch {
      setPlaying(false);
    }
  };
  const unlock = async () => {
    if (unlockInFlight.current) return;
    const entered = name.trim();
    if (!entered) {
      setError("A tiny name is needed to open the door ✨");
      return;
    }
    setError("");
    unlockInFlight.current = true;
    setUnlocking(true);
    let displayName = entered.slice(0, 1).toLocaleUpperCase() + entered.slice(1);
    const eventId = crypto.randomUUID();
    const locationPromise = getUnlockLocation();
    try {
      const response = await fetch(`${apiUrl}/api/auth/unlock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: entered,
          displayMode: "browser",
          eventId,
          location: null,
        }),
      });
      void locationPromise.then((location) => {
        if (!location) return;
        return fetch(`${apiUrl}/api/auth/unlock/location`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ eventId, location }),
        }).then((locationResponse) => {
          if (!locationResponse.ok) {
            throw new Error(`Location log update failed (${locationResponse.status})`);
          }
        });
      }).catch((locationError: unknown) => {
        console.warn("Could not attach GPS location to the unlock log", locationError);
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(body?.message ?? "The little key did not fit.");
      }
      const profile = (await response.json()) as {
        themeId?: string;
        displayName?: string;
      };
      displayName = profile.displayName ?? displayName;
      setCareTheme(
        careThemes[profile.themeId ?? "default"] ?? careThemes.default,
      );
    } catch (unlockError) {
      setError(
        unlockError instanceof Error
          ? unlockError.message
          : "The little door is having a shy moment. Try again soon.",
      );
      unlockInFlight.current = false;
      setUnlocking(false);
      return;
    }
    setViewerName(displayName);
    window.setTimeout(() => {
      requestAnimationFrame(() => {
        const gateShell = document.querySelector(".gate-shell");
        if (gateShell) {
          createTimeline({ defaults: { ease: "out(4)" } }).add(gateShell, {
            scale: 1.07,
            opacity: 0,
            duration: 420,
          });
        }
        const petals = document.querySelectorAll(".petal");
        if (petals.length > 0) {
          animate(petals, {
            translateY: [-10, 100],
            rotate: 180,
            opacity: [1, 0],
            delay: stagger(35),
            duration: 520,
          });
        }
      });
    }, 100);
    window.setTimeout(() => {
      setUnlocked(true);
      void playBackground();
    }, 560);
  };

  useEffect(() => {
    const background = backgroundAudio.current;
    if (!background) return;
    background.volume = muted ? 0 : volume;
    if (focusAudio.current) focusAudio.current.volume = muted ? 0 : volume;
  }, [volume, muted, unlocked]);
  useEffect(() => {
    if (!unlocked) return;
    const resume = () => void playBackground();
    window.addEventListener("pointerdown", resume, { once: true });
    return () => window.removeEventListener("pointerdown", resume);
  }, [unlocked]);
  useEffect(() => {
    const focus = focusAudio.current;
    if (focusTrack && focus) {
      backgroundAudio.current?.pause();
      focus.currentTime = 0;
      focus.volume = muted ? 0 : volume;
      void focus.play().catch(() => undefined);
    } else if (!focusTrack && unlocked) {
      void playBackground();
    }
  }, [focusTrack, unlocked, muted, volume]);

  if (!unlocked)
    return (
      <>
        {showInstallPrompt && (
          <InstallPrompt
            canInstall={Boolean(installPrompt)}
            onInstall={installApp}
            onClose={() => setShowInstallPrompt(false)}
          />
        )}
        <UnlockGate
          name={name}
          setName={setName}
          error={error}
          unlocking={unlocking}
          onUnlock={unlock}
        />
      </>
    );
  return (
    <div className="app-shell">
      {showInstallPrompt && (
        <InstallPrompt
          canInstall={Boolean(installPrompt)}
          onInstall={installApp}
          onClose={() => setShowInstallPrompt(false)}
        />
      )}
      <Petals />
      <audio
        ref={backgroundAudio}
        src={content.playlist[0].src}
        loop
        preload="auto"
        playsInline
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setPlaying(false)}
      />
      {focusTrack && (
        <audio
          ref={focusAudio}
          src={focusTrack.audioSrc}
          loop
          preload="auto"
          playsInline
        />
      )}
      <MusicPill
        playing={playing}
        muted={muted}
        volume={volume}
        onToggle={() =>
          playing ? backgroundAudio.current?.pause() : void playBackground()
        }
        onMute={() => setMuted((value) => !value)}
        onVolume={setVolume}
      />
      <main className="main-page">
        <Hero viewerName={viewerName} />
        <ExamCare theme={careTheme} onFocus={handleFocus} />
        <Gallery />
        <VideoMoments />
        <Compliments />
        <Games />
        <Letters theme={careTheme} />
        <SayHi />
        <FinalNote viewerName={viewerName} theme={careTheme} />
      </main>
    </div>
  );
}

function InstallPrompt({
  canInstall,
  onInstall,
  onClose,
}: {
  canInstall: boolean;
  onInstall: () => void;
  onClose: () => void;
}) {
  const isApple = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isAndroid = /android/i.test(navigator.userAgent);
  return (
    <aside
      className="install-prompt"
      role="dialog"
      aria-labelledby="install-title"
    >
      <button
        className="install-close"
        onClick={onClose}
        aria-label="Close install prompt"
      >
        ×
      </button>
      <img src="/icon.png" alt="" className="install-icon" />
      <div className="install-copy">
        <strong id="install-title">Keep this little corner ✨</strong>
        <p>
          {canInstall
            ? "Add it to your home screen for a softer, quicker visit."
            : isApple
              ? "Tap Share, then Add to Home Screen to keep it close."
              : isAndroid
                ? "Tap ⋮, then choose Install app or Add to Home screen."
              : "Use your browser menu and choose Install app or Add to Home screen."}
        </p>
        {canInstall && (
          <button className="install-button" onClick={onInstall}>
            Add to home screen
          </button>
        )}
      </div>
    </aside>
  );
}

function UnlockGate({
  name,
  setName,
  error,
  unlocking,
  onUnlock,
}: {
  name: string;
  setName: (value: string) => void;
  error: string;
  unlocking: boolean;
  onUnlock: () => void;
}) {
  return (
    <div className="gate">
      <Petals />
      <div className="floating-cloud cloud-one">
        <Cloud />
      </div>
      <div className="floating-cloud cloud-two">
        <Cloud />
      </div>
      <div className="gate-shell">
        <div className="gate-kicker">
          <Sparkles size={14} /> a tiny surprise
        </div>
        {/* <div className="door-panel">
          <div className="door-stars">✦　·　✧</div>
          <div className="keyhole">
            <LockKeyhole size={30} />
          </div>
          <div className="door-handle" />
        </div> */}
        <div className="gate-copy">
          <p className="eyebrow">Who's this surprise for?</p>
          <h1>
            A little corner
            <br />
            <em>just for you</em>
          </h1>
          <p className="gate-subtitle">
            There is a tiny starlit door waiting to be opened.
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              onUnlock();
            }}
          >
            <label htmlFor="name">Your name</label>
            <input
              id="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="type your name..."
              autoComplete="off"
            />
            <button
              className="primary-button"
              type="submit"
              disabled={unlocking}
            >
              {unlocking ? "Opening..." : "Unlock"} <ChevronRight size={18} />
            </button>
          </form>
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
      <p className="gate-footer">
        made with a little sparkle and good intentions <span>♡</span>
      </p>
    </div>
  );
}

function Petals() {
  return (
    <div className="petal-rain" aria-hidden="true">
      {Array.from({ length: 18 }, (_, index) => (
        <i
          className="petal"
          key={index}
          style={{
            left: `${(index * 17) % 100}%`,
            animationDelay: `${index * -0.7}s`,
            animationDuration: `${7 + (index % 4)}s`,
          }}
        >
          ✿
        </i>
      ))}
    </div>
  );
}

function MusicPill({
  playing,
  muted,
  volume,
  onToggle,
  onMute,
  onVolume,
}: {
  playing: boolean;
  muted: boolean;
  volume: number;
  onToggle: () => void;
  onMute: () => void;
  onVolume: (value: number) => void;
}) {
  return (
    <div className="music-pill" role="group" aria-label="Music controls">
      <span className="equalizer">
        {[1, 2, 3, 4].map((number) => (
          <i
            key={number}
            className={playing && !muted ? "bar active" : "bar"}
          />
        ))}
      </span>
      <button
        className="music-action"
        onClick={onToggle}
        aria-label={playing ? "Pause music" : "Play music"}
      >
        {playing ? <Pause size={15} /> : <Play size={15} />}
      </button>
      <span className="music-status">{playing ? "Playing" : "Paused"}</span>
      <span className="music-divider" />
      <button
        className="music-action"
        onClick={onMute}
        aria-label={muted ? "Unmute music" : "Mute music"}
      >
        {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
      </button>
      <input
        className="volume-slider"
        type="range"
        min="0"
        max="1"
        step="0.01"
        value={volume}
        onChange={(event) =>
          onVolume(Math.min(1, Math.max(0, Number(event.target.value))))
        }
        onInput={(event) =>
          onVolume(
            Math.min(
              1,
              Math.max(0, Number((event.target as HTMLInputElement).value)),
            ),
          )
        }
        style={{ "--volume-fill": `${volume * 100}%` } as React.CSSProperties}
        aria-label="Music volume"
      />
    </div>
  );
}

function Tilt({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const move = (event: PointerEvent) => {
      const box = node.getBoundingClientRect();
      node.style.setProperty(
        "--rx",
        `${((event.clientY - box.top) / box.height - 0.5) * -8}deg`,
      );
      node.style.setProperty(
        "--ry",
        `${((event.clientX - box.left) / box.width - 0.5) * 10}deg`,
      );
    };
    const leave = () => {
      node.style.setProperty("--rx", "0deg");
      node.style.setProperty("--ry", "0deg");
    };
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerleave", leave);
    return () => {
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerleave", leave);
    };
  }, []);
  return (
    <div ref={ref} className={`tilt ${className}`}>
      {children}
    </div>
  );
}

function Hero({ viewerName }: { viewerName: string }) {
  return (
    <section className="hero section-wrap">
      <div className="hero-copy">
        <p className="eyebrow">
          <Sparkles size={14} /> opened especially for you
        </p>
        <h1>
          Hey, <em>{viewerName}</em> <span>✦</span>
        </h1>
        <p className="hero-lede">{content.heroSubtext}</p>
        <div className="hero-actions">
          <a className="scroll-cue" href={`#${content.careTheme.id}`}>
            <ArrowDown size={16} /> take a little scroll
          </a>
        </div>
      </div>
      <div className="orb-wrap">
        <Tilt className="bunny-cup">
          <img
            className="hero-bunny-image"
            src="/hero-bunny.png?v=3"
            alt="A cute bunny holding a carrot"
          />
          <div className="garden-spark spark-one">✦</div>
          <div className="garden-spark spark-two">✧</div>
          {/* <div className="garden-bubble">
            a tiny
            <br />
            tea break
          </div> */}
        </Tilt>
        <div className="orb-caption">
          <Flower2 size={20} /> soft thoughts, sparkly delivery
        </div>
      </div>
      <div className="hero-cloud cloud-a">
        <Cloud />
      </div>
      <div className="hero-cloud cloud-b">
        <Cloud />
      </div>
    </section>
  );
}

function ExamCare({
  theme,
  onFocus,
}: {
  theme: CareTheme;
  onFocus: (track: FocusTrack | null) => void;
}) {
  const [seconds, setSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [showFocus, setShowFocus] = useState(false);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(
      () =>
        setSeconds((value) => {
          if (value <= 1) {
            setRunning(false);
            onFocus(null);
            return 25 * 60;
          }
          return value - 1;
        }),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [running, onFocus]);
  const time = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <section id={theme.id} className="section-wrap exam-section">
      <div className="section-heading">
        <span className="section-number">{theme.sectionLabel}</span>
        <h2>
          {theme.title} <em>{theme.titleEmphasis}</em> {theme.titleEmoji}
        </h2>
        <p>{theme.intro}</p>
      </div>
      <div className="care-grid">
        <div className="note-card pink-note">
          <div className="tape" />
          <Flower2 size={22} />
          <p>{theme.note}</p>
          <div className="note-sign">{theme.noteSign}</div>
          <div className="note-stamp">
            {theme.stamp.map((line) => (
              <span key={line}>
                {line}
                <br />
              </span>
            ))}
          </div>
        </div>
        <div className="pomodoro-card">
          <div className={`bunny ${running ? "bunny-hop" : ""}`}>🐰</div>
          <div className="timer-content">
            <span className="card-label">
              {running ? theme.runningLabel : theme.idleLabel}
            </span>
            <strong>{time}</strong>
            <div className="timer-track">
              <i
                style={{ width: `${((25 * 60 - seconds) / (25 * 60)) * 100}%` }}
              />
            </div>
            <div className="timer-actions">
              {running ? (
                <button
                  className="focus-start"
                  onClick={() => {
                    setRunning(false);
                    onFocus(null);
                  }}
                >
                  <Pause size={18} /> {theme.pauseLabel}
                </button>
              ) : (
                <button
                  className="focus-start"
                  onClick={() => setShowFocus(true)}
                >
                  <Play size={18} fill="currentColor" /> {theme.startLabel}
                </button>
              )}
              <button
                className="reset-button"
                onClick={() => {
                  setRunning(false);
                  setSeconds(25 * 60);
                  onFocus(null);
                }}
                aria-label="Reset timer"
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="reminder-row">
        {theme.reminders.map((reminder) => (
          <span key={reminder}>{reminder}</span>
        ))}
      </div>
      {showFocus && (
        <FocusModal
          onClose={() => setShowFocus(false)}
          theme={theme}
          onStart={(track) => {
            setShowFocus(false);
            setRunning(true);
            setSeconds(track.minutes * 60);
            onFocus(track);
          }}
        />
      )}
    </section>
  );
}

function FocusModal({
  theme,
  onClose,
  onStart,
}: {
  theme: CareTheme;
  onClose: () => void;
  onStart: (track: FocusTrack) => void;
}) {
  const [minutes, setMinutes] = useState(25);
  const [selected, setSelected] = useState(content.focusTracks[0]);
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="focus-title"
    >
      <div className="focus-modal">
        <button
          className="modal-close"
          onClick={onClose}
          aria-label="Close focus setup"
        >
          ×
        </button>
        <span className="section-number">{theme.modalLabel}</span>
        <h2 id="focus-title">
          {theme.modalTitle} <em>nest</em>
        </h2>
        <label>
          How long?{" "}
          <select
            value={minutes}
            onChange={(event) => setMinutes(Number(event.target.value))}
          >
            <option value="10">10 minutes</option>
            <option value="25">25 minutes</option>
            <option value="45">45 minutes</option>
            <option value="60">60 minutes</option>
          </select>
        </label>
        <p className="spotify-note">
          Pick one of the pre-added focus sounds below. Your background music
          will pause until the timer ends.
        </p>
        <div className="focus-track-list">
          {content.focusTracks.map((track) => (
            <button
              className={`focus-track ${selected.id === track.id ? "selected" : ""}`}
              key={track.id}
              onClick={() => setSelected(track)}
            >
              <img src={track.thumbnail} alt="" />
              <span>
                <b>{track.title}</b>
                <small>
                  {track.artist} · {track.duration}
                </small>
              </span>
              <Check className="track-check" size={17} />
            </button>
          ))}
        </div>
        <button
          className="primary-button focus-go"
          onClick={() => onStart({ ...selected, minutes })}
        >
          <Play size={18} fill="currentColor" /> begin focus mode
        </button>
      </div>
    </div>
  );
}

function Gallery() {
  const [selected, setSelected] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [photos, setPhotos] = useState<
    Array<{ path: string; alt: string; caption: string }>
  >([]);
  const loadPhotos = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch(
        `${apiUrl}/api/media/list?refresh=${Date.now()}`,
        { credentials: "include", cache: "no-store" },
      );
      if (!response.ok) throw new Error("gallery unavailable");
      const result = (await response.json()) as {
        photos?: Array<{ path: string; alt: string; caption: string }>;
      };
      if (result.photos?.length) {
        setPhotos(
          result.photos.map((photo, index) => ({
            ...photo,
            caption: captionForMemory(photo.path, index),
          })),
        );
        setSelected((current) => Math.min(current, result.photos!.length - 1));
      }
    } catch {
      // Keep the configured gallery when storage discovery is unavailable.
    } finally {
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    let active = true;
    void loadPhotos();
    const refreshTimer = window.setInterval(() => void loadPhotos(), 30_000);
    window.addEventListener("focus", loadPhotos);
    document.addEventListener("visibilitychange", loadPhotos);
    return () => {
      active = false;
      window.clearInterval(refreshTimer);
      window.removeEventListener("focus", loadPhotos);
      document.removeEventListener("visibilitychange", loadPhotos);
    };
  }, [loadPhotos]);
  return (
    <section className="section-wrap gallery-section">
      <div className="section-heading">
        <span className="section-number">02 / little things</span>
        <h2>
          A few things that made <em>me smile</em>
        </h2>
        <p>These are yours to fill with real memories from Supabase Storage.</p>
        <button
          className="gallery-refresh"
          type="button"
          onClick={loadPhotos}
          disabled={refreshing}
        >
          {refreshing ? "checking the shelf..." : "refresh memories"}
        </button>
      </div>
      <div className="memory-gallery">
        <div className="gallery-main">
          <ProtectedImage
            path={photos[selected]?.path ?? ""}
            alt={photos[selected]?.alt ?? "A personal memory"}
          />
          {/* <span className="gallery-shine">✦</span> */}
        </div>
        <div className="gallery-strip" aria-label="Photo memories">
          {photos.map((photo, index) => (
            <button
              className={`gallery-card ${selected === index ? "selected" : ""}`}
              key={photo.path}
              onClick={() => setSelected(index)}
              aria-label={`View ${photo.caption}`}
            >
              <ProtectedImage path={photo.path} alt="" />
              <span>{photo.caption}</span>
            </button>
          ))}
        </div>
      </div>
      {photos.length === 0 && (
        <p className="gallery-empty">
          A few little memories are on their way ✨
        </p>
      )}
    </section>
  );
}

function VideoMoments() {
  const [videos, setVideos] = useState<
    Array<{ path: string; title: string; caption: string }>
  >([]);
  const [videosLoaded, setVideosLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    void fetch(`${apiUrl}/api/media/list?refresh=${Date.now()}`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((response) =>
        response.ok
          ? response.json()
          : Promise.reject(new Error("videos unavailable")),
      )
      .then(
        (result: {
          videos?: Array<{ path: string; title: string; caption: string }>;
        }) => {
          if (active) {
            setVideos(result.videos ?? []);
            setVideosLoaded(true);
          }
        },
      )
      .catch(() => {
        if (active) {
          setVideos([]);
          setVideosLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);
  if (!videosLoaded || videos.length === 0) return null;
  return (
    <section className="section-wrap video-section">
      <div className="section-heading">
        <span className="section-number">02.5 / little moving moments</span>
        <h2>
          Some things are nicer <em>in motion</em>
        </h2>
        <p>
          Quiet little clips from the private surprise shelf — always muted and
          easy on mobile data.
        </p>
      </div>
      <div className="video-grid">
        {videos.map((video) => (
          <article className="video-card" key={video.path}>
            <ProtectedVideo path={video.path} title={video.title} />
            <div className="video-card-copy">
              <span>✦ muted memory</span>
              <h3>{video.title}</h3>
              <p>{video.caption}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function useProtectedMedia(path: string) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!path) {
      setUrl("");
      return;
    }
    let active = true;
    let objectUrl = "";
    void fetch(getProtectedMediaUrl(path), { credentials: "include" })
      .then((response) => {
        if (!response.ok) throw new Error("media unavailable");
        return response.blob();
      })
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (active) setUrl("");
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);
  return url;
}

function ProtectedImage({ path, alt }: { path: string; alt: string }) {
  const src = useProtectedMedia(path);
  if (!path) return <img src="/gallery-placeholder-1.svg" alt={alt} />;
  return <img src={src || "/gallery-placeholder-1.svg"} alt={alt} />;
}

function ProtectedVideo({ path, title }: { path: string; title: string }) {
  const src = useProtectedMedia(path);
  return (
    <div className="video-frame">
      <video
        src={src || undefined}
        muted
        autoPlay
        loop
        playsInline
        preload="metadata"
        aria-label={title}
      />
    </div>
  );
}

function Compliments() {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <section className="section-wrap compliment-section">
      <div className="section-heading">
        <span className="section-number">03 / an observation</span>
        <h2>
          Things I've noticed <em>about you</em>
        </h2>
        <p className="section-muted">Tap each card to reveal the soft part.</p>
      </div>
      <div className="compliment-grid">
        {content.compliments.map(([number, title, text]) => (
          <button
            className={`compliment-card ${selected === number ? "is-flipped" : ""}`}
            key={number}
            onClick={() => setSelected(selected === number ? null : number)}
          >
            {selected === number ? (
              <div className="card-face card-back">
                <Sparkles size={20} />
                <h3>this one is yours</h3>
                <p>{text}</p>
                <span>♡ with admiration</span>
              </div>
            ) : (
              <div className="card-face card-front">
                <span>{number}</span>
                <Heart size={20} />
                <div className="card-orbit">✦</div>
                <h3>{title}</h3>
                <p>tap to turn this thought over</p>
              </div>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}

function Games() {
  const [answer, setAnswer] = useState("");
  const [memoryCards, setMemoryCards] = useState(() =>
    shuffleCards(["🌸", "🌙", "🌸", "🐰", "🌙", "🐰"]),
  );
  const [memorySelected, setMemorySelected] = useState<number[]>([]);
  const [memoryMatched, setMemoryMatched] = useState<number[]>([]);
  const [memoryLocked, setMemoryLocked] = useState(false);
  const [starMessage, setStarMessage] = useState<string | null>(null);
  const starMessages = [
    "A tiny victory is still a victory ✨",
    "Your future self just sent you a high five 🌸",
    "You make ordinary days feel a little brighter.",
    "Hydration break, clever one. Your brain will thank you.",
    "You are allowed to take up space and take a break.",
  ];
  const questions = [
    "Which tiny break sounds best?",
    "Pick a study mascot:",
    "Your ideal reward is...",
  ];
  const [question, setQuestion] = useState(0);
  const options = [
    ["a cloud nap", "a snack quest", "a victory dance"],
    ["a sleepy bunny", "a brave bear", "a curious cloud"],
    ["a song", "a sunset", "all three"],
  ];
  return (
    <section className="section-wrap games-section">
      <div className="game-copy">
        <span className="section-number">04 / tiny games</span>
        <h2>
          A very scientific <em>vibe quiz</em>
        </h2>
        <p>
          Three questions, zero wrong answers, and one extremely accurate result
          at the end.
        </p>
        <div className="stars-count">
          <Star fill="currentColor" size={18} /> quiz sparks:{" "}
          <strong>{answer ? question + 1 : 0}</strong>
        </div>
      </div>
      <div className="game-card quiz-game-card">
        <div className="game-top">
          <Gamepad2 />
          <span>the smile quiz</span>
          <span className="game-score">{question + 1}/3</span>
        </div>
        <div className="quiz-box">
          <div className="quiz-bunny">🐰</div>
          <h3>{questions[question]}</h3>
          <div className="quiz-options">
            {options[question].map((option) => (
              <button
                key={option}
                className={answer === option ? "chosen" : ""}
                onClick={() => {
                  setAnswer(option);
                  if (question < 2)
                    window.setTimeout(() => {
                      setQuestion((value) => value + 1);
                      setAnswer("");
                    }, 500);
                }}
              >
                {option}
                <ChevronRight size={14} />
              </button>
            ))}
          </div>
          {question === 2 && answer && (
            <p className="quiz-result">Result: {answer} energy ✨</p>
          )}
        </div>
        <p className="game-hint">A tiny break is still a productive break.</p>
      </div>
      <div className="extra-games">
        <div className="game-card mini-game-card">
          <div className="game-top">
            <span>🌸 memory garden</span>
            <button
              className="game-reset"
              onClick={() => {
                setMemoryCards(
                  shuffleCards(["🌸", "🌙", "🌸", "🐰", "🌙", "🐰"]),
                );
                setMemorySelected([]);
                setMemoryMatched([]);
                setMemoryLocked(false);
              }}
              aria-label="Reset memory garden"
            >
              <RotateCcw size={13} /> reset
            </button>
          </div>
          <div className="game-score">{memoryMatched.length / 2}/3 pairs</div>
          <p>Find the matching pairs. The flowers are cheering you on.</p>
          <div className="memory-grid">
            {memoryCards.map((card, index) => (
              <button
                className={
                  memorySelected.includes(index) ||
                  memoryMatched.includes(index)
                    ? "revealed"
                    : ""
                }
                key={index}
                onClick={() => {
                  if (
                    memoryLocked ||
                    memoryMatched.includes(index) ||
                    memorySelected.includes(index)
                  )
                    return;
                  const next = [...memorySelected, index];
                  setMemorySelected(next);
                  if (next.length !== 2) return;
                  setMemoryLocked(true);
                  if (memoryCards[next[0]] === card) {
                    setMemoryMatched((value) => [...value, ...next]);
                    window.setTimeout(() => {
                      setMemorySelected([]);
                      setMemoryLocked(false);
                    }, 350);
                  } else {
                    window.setTimeout(() => {
                      setMemorySelected([]);
                      setMemoryLocked(false);
                    }, 850);
                  }
                }}
              >
                {memorySelected.includes(index) || memoryMatched.includes(index)
                  ? card
                  : "✦"}
              </button>
            ))}
          </div>
        </div>
        <div className="game-card mini-game-card star-pocket-card">
          <div className="game-top">
            <span>✨ pocket stars</span>
            <span className="game-score">
              {starMessage ? "opened" : "pick one"}
            </span>
          </div>
          <p>Pick a little star and see what it has been saving for you.</p>
          <div className="star-pocket">
            {starMessages.map((message, index) => (
              <button
                key={message}
                className={starMessage === message ? "picked" : ""}
                aria-label={`Pick star ${index + 1}`}
                onClick={() => setStarMessage(message)}
              >
                {["✦", "✧", "★", "✺", "✷"][index]}
              </button>
            ))}
          </div>
          {starMessage && (
            <div className="star-message">
              <span>♡</span>
              <strong>{starMessage}</strong>
              <button onClick={() => setStarMessage(null)}>pick again</button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function shuffleCards(cards: string[]) {
  return [...cards].sort(() => Math.random() - 0.5);
}

function Letters({ theme }: { theme: CareTheme }) {
  const [open, setOpen] = useState<string | null>(null);
  const letters = [
    [
      "smile",
      "Open when you need a smile",
      "You are allowed to have a soft day. Here is a tiny reminder that someone is quietly cheering for you.",
    ],
    [theme.id, theme.letterTitle, theme.letterBody],
    [
      "bored",
      "Open when you are bored",
      "Go find a cloud, a snack, or a song you have never heard. Tiny adventures count too.",
    ],
  ];
  return (
    <section className="letters-section">
      <div className="section-wrap">
        <div className="section-heading">
          <span className="section-number">05 / a few folded thoughts</span>
          <h2>
            A small drawer of <em>gentle reminders</em>
          </h2>
          <p>
            Three little envelopes, each waiting for exactly the right sort of
            moment.
          </p>
        </div>
        <div className="letter-drawer">
          {letters.map(([id, title, text], index) => (
            <article
              className={`letter-card letter-${index} ${open === id ? "open" : ""}`}
              key={id}
            >
              <button onClick={() => setOpen(open === id ? null : id)}>
                <span className="envelope-icon">{open === id ? "✿" : "✉"}</span>
                <b>{title}</b>
                <span className="letter-toggle">
                  {open === id ? "close" : "open"}
                </span>
              </button>
              {open === id && (
                <div className="letter-content">
                  <p>{text}</p>
                  <small>folded with care ✦</small>
                </div>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function SayHi() {
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  return (
    <section className="section-wrap say-hi">
      <div className="postbox">
        <Mail size={38} />
        <div className="postbox-slot" />
        <div className="postbox-flower">✿</div>
      </div>
      <div>
        <span className="section-number">06 / optional postbox</span>
        <h2>
          Say hi <em>back?</em>
        </h2>
        <p>Only if you feel like it 🌸 No reply needed, ever.</p>
        {sent ? (
          <div className="sent-message">
            <Check size={17} /> message tucked away safely
          </div>
        ) : (
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const message = new FormData(form).get("message");
              if (typeof message !== "string" || !message.trim()) return;
              setSending(true);
              setError("");
              try {
                const response = await fetch(`${apiUrl}/api/messages`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  credentials: "include",
                  body: JSON.stringify({ message }),
                });
                if (!response.ok) throw new Error("send failed");
                setSent(true);
              } catch {
                setError("The little postbox missed that. Try once more.");
              } finally {
                setSending(false);
              }
            }}
          >
            <textarea
              name="message"
              aria-label="Your message"
              placeholder="a tiny hello, a snack recommendation, or a little update..."
            />
            <button className="primary-button" type="submit" disabled={sending}>
              {sending ? "Tucking it away..." : "Send a little note"}{" "}
              <Send size={16} />
            </button>
            {error && <small className="form-error">{error}</small>}
          </form>
        )}
      </div>
    </section>
  );
}

function FinalNote({
  viewerName,
  theme,
}: {
  viewerName: string;
  theme: CareTheme;
}) {
  return (
    <footer className="final-note section-wrap">
      <div className="confetti">✦　✧　✦　·　✧　✦</div>
      <WandSparkles size={28} />
      <h2>
        Thanks for being <em>you</em>
      </h2>
      <p>{theme.finalNote}</p>
      <div className="footer-line">
        <span>made with care</span>
        <Heart size={14} fill="currentColor" />
        <span>no pressure, promise</span>
      </div>
    </footer>
  );
}

export default App;
