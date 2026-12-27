DSP=:88; PORT=8661; export PLOUT=$S/pl.txt; rm -f $PLOUT; . $S/b/nat.sh; 
say() { echo "$(date +%s%3N) $*" >> $S/pl.steps; }; rm -f $S/pl.steps
hitxy() { grep "^hit $1" $D/state | head -1 | awk '{print int($4+$6/2), int($5+$7/2)}'; }
say start-menu; for i in 1 2 3; do xdotool key super; z .6; xdotool key super; z .6; done
say notepad; xdotool mousemove $(( $(st "dicon 0 0" | cut -d' ' -f3) + 40 )) 40; grep '^hit pin' $D/state | head -3; xdotool mousemove $(hitxy "pin notepad") click 1; w8 'grep -q "^app notepad .* Notepad$" $D/state' 60; z 2
say typing; xdotool type --delay 60 "the quick brown fox jumps over"; z .5
say settings-app; xdotool mousemove $(hitxy "pin settings") click 1; z 4
say drag; c=$(grep '^client .*focus=1' $D/state | head -1); set -- $c; X=$(($4+150)); Y=$(($5+15)); xdotool mousemove $X $Y mousedown 1; for i in $(seq 40); do xdotool mousemove $((X+i*4)) $((Y+i*2)); done; xdotool mouseup 1; z .5
say theme; sed -i 's/"accent":"#2563eb"/"accent":"#dc2626","darkui":false/' $D/settings.json; z 5
say minimise-restore; xdotool key super+Down; z 1; xdotool key alt+Tab; z 1
say overview; xdotool key super+Tab; z 2; xdotool key Escape; z 1
say workspace; xdotool key ctrl+alt+Right; z 1; xdotool key ctrl+alt+Left; z 1
say lock; xdotool key super+l; z 2
say end; import -window root $S/e3.png; kill $NP $RDP $XV
