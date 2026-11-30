#!/bin/sh
# Run one foreground task. When it ends, its window's ccmux sidebars close if nothing else is left there
# (scripts/tmux-leftover.sh); other work stays. With tmux/pi-tabs.conf's hooks the same rule applies when a
# signal stops this wrapper before it can check (one sent to the pane's processes, kill).
"$@"
result=$?
# A Pi preview: redraw the Panels tab row of the Pi that owns it now, without this exiting pane.
if [ -n "$PI_PANELS_OWNER" ] && [ -n "$PI_TABS" ]; then
  node --no-warnings "$PI_TABS" refresh-pane "$TMUX_PANE" gone 2>/dev/null
fi
case ${TMUX_PANE:-} in
  %|%*[!0-9]*) ;;
  %*)
    if [ -n "$TMUX" ]; then
      # This task has finished: marked before looking, so when tasks in one window finish together, the last
      # to look sees every other one finished. The mark names this process, which runs the pane until it
      # exits, so a pane respawned with something else is not taken for finished.
      tmux set-option -p -t "$TMUX_PANE" @pi_task_done "$$" 2>/dev/null
      sh "$(dirname "$0")/tmux-leftover.sh" "$TMUX_PANE"
    fi ;;
esac
exit "$result"
