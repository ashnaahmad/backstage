#!/bin/sh
# The one rule for a window something has left: once every pane in it is a ccmux sidebar or a task whose
# wrapper (scripts/tmux-task.sh) has finished, nothing in it is anyone's work, and its sidebars close; the
# window closes with its last pane. Any other pane (a shell, an editor kept for unsaved text, a Pi, a task
# still running, a sidebar still starting) keeps them. Finished wrappers are not closed: each exits with
# its task's status.
#   tmux-leftover.sh @N    window @N (preview windows, the hooks in tmux/pi-tabs.conf)
#   tmux-leftover.sh %N    the window of pane %N, wherever it is now (a finished wrapper's own pane)
#   tmux-leftover.sh all   every window (the hooks' sweep, scripts/tmux-tabs.mjs)
# A sidebar is a pane whose own process is `ccmux sidebar`, not any ccmux (its picker is someone's work).
# A finished wrapper has marked its pane with its own process, which must still be the pane's: a pane
# respawned with something else is not taken for finished. The sidebars are closed only if the window still
# holds exactly the panes judged, each as judged: tmux checks that and closes them in one pass of its command
# queue (if-shell -F inserts its commands right after itself, with no event or other client's command between;
# a synchronous hook on kill-pane could still act between two kills, and none of ours is).
# A candidate sidebar runs ccmux in a pane titled as ccmux's sidebar; it is one only if the pane's own process
# is exactly `ccmux sidebar`, as every launcher starts it (checked below): the title stays with the pane when it
# is respawned with something else, such as ccmux's picker or a one-shot `ccmux sidebar --toggle`.
candidate='#{&&:#{&&:#{==:#{pane_current_command},ccmux},#{==:#{pane_title},ccmux-sidebar}},#{!=:#{pane_dead},1}}'
finished='#{&&:#{@pi_task_done},#{==:#{@pi_task_done},#{pane_pid}}}'
# Each candidate as `ID:process`, each finished wrapper as nothing (it may be gone by the time tmux checks), and
# anything else as `x`.
state="#{?$candidate,#{pane_id}:#{pane_pid} ,#{?$finished,,x}}"
judge() {
  # Only a pane or window ID: an empty or relative target would be resolved to some current window.
  case $1 in [%@]*) ;; *) return 2 ;; esac
  case ${1#?} in ''|*[!0-9]*) return 2 ;; esac
  sidebars=$(tmux list-panes -t "$1" -F "$state" 2>/dev/null | tr -d '\n')
  case $sidebars in ''|*x*) return 0 ;; esac
  close=
  for sidebar in $sidebars; do
    ps -o args= -p "${sidebar#*:}" 2>/dev/null | grep -Eq '^([^ ]*/)?ccmux sidebar$' || return 0
    close="$close${close:+ ; }kill-pane -t ${sidebar%:*}"
  done
  # Closed only if, when tmux checks, the window holds exactly these sidebars, run by the same processes, and
  # nothing else but finished wrappers.
  tmux if-shell -F -t "$1" "#{==:#{P:$state},$sidebars}" "$close" 2>/dev/null
}
if [ "$1" = all ]; then
  for window in $(tmux list-windows -a -F '#{window_id}' | sort -u); do judge "$window"; done
  exit 0
fi
judge "$1"
