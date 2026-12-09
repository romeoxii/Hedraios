import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError, setToken } from "../lib/apiClient";
import { useAuth } from "../hooks/useAuth";
import { ThemeToggle } from "./ThemeToggle";

function maskEmail(email: string): string {
    const [local, domain] = email.split("@");
    if (!domain || local.length === 0) return email;
    const head = local.length <= 3 ? local.slice(0, 1) : local.slice(0, 3);
    return `${head}•••@${domain}`;
}

export function AuthGate({ onBack }: { onBack?: () => void }) {
    const { refresh } = useAuth();
    const [email, setEmail] = useState("");
    const [sent, setSent] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [cooldown, setCooldown] = useState(0);
    const [code, setCode] = useState("");
    const [codeBusy, setCodeBusy] = useState(false);
    const cooldownTimer = useRef<number | null>(null);
    const emailEmpty = !email.trim();

    useEffect(
        () => () => {
            if (cooldownTimer.current != null) {
                window.clearInterval(cooldownTimer.current);
            }
        },
        [],
    );

    async function sendLink(e?: FormEvent) {
        e?.preventDefault();
        if (!email.trim() || busy) return;
        setBusy(true);
        setError("");

        try {
            await api("/auth/magic-link", {
                method: "post",
                data: { email: email.trim() },
            });
            setSent(true);
            startCooldown();
        } catch (err) {
            setError(
                err instanceof ApiError && err.status === 429
                    ? "Too many attempts — try again in a minute."
                    : err instanceof Error
                      ? err.message
                      : "Something went wrong.",
            );
        } finally {
            setBusy(false);
        }
    }

    async function submitCode(e: FormEvent) {
        e.preventDefault();
        if (code.length !== 6 || codeBusy) return;
        setCodeBusy(true);
        setError("");

        try {
            const res = await api<{ token: string }>("/auth/code", {
                method: "post",
                data: { email: email.trim(), code },
            });
            setToken(res.token);
            await refresh();
        } catch (err) {
            setError(
                err instanceof ApiError && err.status === 429
                    ? "Too many attempts — try again in a minute."
                    : err instanceof ApiError && err.status === 422
                      ? "That code is invalid or has expired."
                      : "Something went wrong.",
            );
        } finally {
            setCodeBusy(false);
        }
    }

    // Resends cost emails (2 an hour on the free sender), so repeats wait 60s.
    function startCooldown() {
        if (cooldownTimer.current != null) {
            window.clearInterval(cooldownTimer.current);
        }
        setCooldown(60);
        cooldownTimer.current = window.setInterval(() => {
            setCooldown((c) => {
                if (c <= 1) {
                    if (cooldownTimer.current != null) {
                        window.clearInterval(cooldownTimer.current);
                        cooldownTimer.current = null;
                    }
                    return 0;
                }
                return c - 1;
            });
        }, 1000);
    }

    return (
        <section className="mx-auto flex min-h-svh w-full flex-col px-6 pb-12">
            <div className="flex items-center justify-between py-5">
                <span
                    className="section-title"
                    style={{
                        fontSize: "1.4rem",
                        fontWeight: 800,
                        letterSpacing: "-0.02em",
                        background: "linear-gradient(90deg, var(--accent), var(--hue-reading))",
                        WebkitBackgroundClip: "text",
                        backgroundClip: "text",
                        color: "transparent",
                    }}
                >
                    Hedraios
                </span>
                <ThemeToggle />
            </div>

            <div className="mx-auto flex w-full max-w-[26rem] flex-1 flex-col justify-center pb-16 text-center">
                {onBack && (
                    <button
                        type="button"
                        onClick={onBack}
                        className="link-btn self-start"
                        style={{ fontSize: "0.875rem" }}
                    >
                        ‹ back
                    </button>
                )}
                {error && <p className="alert-error mb-5 mt-5 text-left">{error}</p>}

                {sent ? (
                    <div className="card mt-6 flex flex-col items-center px-6 py-8 text-center">
                        <span
                            className="flex h-12 w-12 items-center justify-center rounded-full"
                            style={{ background: "var(--accent-soft)" }}
                            aria-hidden="true"
                        >
                            <svg
                                width="22"
                                height="22"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="var(--accent)"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                            >
                                <rect x="2" y="4" width="20" height="16" rx="3" />
                                <path d="m2 7 10 6L22 7" />
                            </svg>
                        </span>
                        <p className="section-title mt-4" style={{ fontSize: "1.1rem" }}>
                            Check your email
                        </p>
                        <p className="meta mt-2" style={{ fontSize: "0.875rem" }}>
                            We sent a sign-in link and a 6-digit code to{" "}
                            <strong style={{ color: "var(--text)" }}>
                                {maskEmail(email.trim())}
                            </strong>
                            . Open the link in a browser, or enter the code below if you are in the
                            installed app. Both expire in 15 minutes.
                        </p>
                        <form onSubmit={submitCode} className="mt-5 flex w-full flex-col gap-3">
                            <input
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={6}
                                placeholder="6-digit code"
                                aria-label="Six-digit sign-in code"
                                value={code}
                                onChange={(e) =>
                                    setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                                }
                                className="field text-center"
                                style={{
                                    borderRadius: "14px",
                                    padding: "0.65rem 1rem",
                                    letterSpacing: "0.3em",
                                    fontSize: "1.05rem",
                                }}
                            />
                            <button
                                type="submit"
                                disabled={code.length !== 6 || codeBusy}
                                className="btn btn-primary w-full font-semibold"
                                style={{
                                    borderRadius: "999px",
                                    padding: "0.65rem 1rem",
                                    fontSize: "0.9375rem",
                                }}
                            >
                                {codeBusy ? "Signing in…" : "Sign in with code"}
                            </button>
                        </form>
                        <p className="meta mt-4" style={{ fontSize: "0.8125rem" }}>
                            No link yet?{" "}
                            <button
                                type="button"
                                onClick={() => sendLink()}
                                disabled={busy || cooldown > 0}
                                className="link-btn"
                                style={{ fontSize: "inherit" }}
                            >
                                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend link"}
                            </button>
                        </p>
                    </div>
                ) : (
                    <>
                        <h1
                            className="mt-2"
                            style={{
                                fontSize: "1.65rem",
                                fontWeight: 700,
                                letterSpacing: "-0.02em",
                                color: "var(--text)",
                            }}
                        >
                            Welcome back
                        </h1>
                        <p
                            className="meta mt-3"
                            style={{
                                fontSize: "0.875rem",
                                fontWeight: 400,
                                fontFamily: '"Inter", system-ui, sans-serif',
                            }}
                        >
                            Your journal, prayers, and readings are waiting.
                        </p>
                        <form onSubmit={sendLink} className="mt-7 flex w-full flex-col gap-3">
                            <input
                                type="email"
                                required
                                autoComplete="email"
                                placeholder="Enter email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="field text-center"
                                style={{ borderRadius: "14px", padding: "0.65rem 1rem" }}
                            />
                            <button
                                type="submit"
                                disabled={busy || emailEmpty}
                                className="btn btn-primary w-full font-semibold"
                                style={{
                                    borderRadius: "999px",
                                    padding: "0.65rem 1rem",
                                    fontSize: "0.9375rem",
                                }}
                            >
                                {busy ? "Sending…" : "Continue"}
                            </button>
                        </form>
                        <p className="meta mt-8" style={{ fontSize: "0.8125rem" }}>
                            We&apos;ll email you a sign-in link — no password to remember.
                        </p>
                    </>
                )}
            </div>
        </section>
    );
}
