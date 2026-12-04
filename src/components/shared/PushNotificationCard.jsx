import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, Send, Smartphone } from "lucide-react";
import { sendTestPush } from "../../lib/api.js";
import {
  disableDevicePush,
  enableDevicePush,
  getPushStatus,
} from "../../lib/push.js";
import { Alert } from "../ui/alert.jsx";
import { Badge } from "../ui/badge.jsx";
import { Button } from "../ui/button.jsx";
import { Card, CardContent } from "../ui/card.jsx";

export function PushNotificationCard({
  title = "Mobile & Browser Push Notifications",
  description = "Receive Web Push alerts in the background on this device",
  extraAction = null,
}) {
  const [status, setStatus] = useState({
    supported: true,
    permission: "default",
    subscribed: false,
  });
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const next = await getPushStatus();
      setStatus(next);
    } catch {
      // ignore service worker check errors
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleEnable = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await enableDevicePush();
      await refresh();
      setFeedback({
        variant: "success",
        message: "Mobile Web Push notifications enabled on this device.",
      });
    } catch (err) {
      setFeedback({
        variant: "warning",
        message: err.message || "Could not enable push notifications.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await disableDevicePush();
      await refresh();
      setFeedback({
        variant: "info",
        message: "Push notifications disabled on this device.",
      });
    } catch (err) {
      setFeedback({
        variant: "destructive",
        message: err.message || "Failed to disable push notifications.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await sendTestPush();
      const sent = res?.data?.sent ?? 0;
      setFeedback({
        variant: sent > 0 ? "success" : "info",
        message:
          sent > 0
            ? `Test push notification delivered to ${sent} active subscription(s).`
            : "Enable notifications on this device first to receive live push alerts.",
      });
    } catch (err) {
      setFeedback({
        variant: "destructive",
        message: err.message || "Failed to send test push.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardContent className="p-5 space-y-3">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-muted-foreground">
              <Smartphone className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-sm font-medium text-foreground">
                  {title}
                </h3>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      status.subscribed
                        ? "bg-emerald-600"
                        : status.permission === "denied"
                          ? "bg-red-600"
                          : "bg-border"
                    }`}
                    aria-hidden="true"
                  />
                  {!status.supported
                    ? "Unsupported"
                    : status.subscribed
                      ? "Active on Device"
                      : status.permission === "denied"
                        ? "Blocked"
                        : "Not Subscribed"}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {description}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {status.supported &&
              (status.subscribed ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleTest}
                    disabled={busy}
                  >
                    <Send className="h-4 w-4" />
                    Test Push
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleDisable}
                    disabled={busy}
                  >
                    <BellOff className="h-4 w-4" />
                    Disable
                  </Button>
                </>
              ) : (
                <Button size="sm" onClick={handleEnable} disabled={busy}>
                  <Bell className="h-4 w-4" />
                  {busy ? "Enabling" : "Enable Mobile Push"}
                </Button>
              ))}
            {extraAction}
          </div>
        </div>

        {feedback && (
          <Alert variant={feedback.variant} message={feedback.message} />
        )}
      </CardContent>
    </Card>
  );
}
