/* dispuser165_t.sh: rudolfd's own code for rudolf-display (rudolfd-keys.inc), alone:
 *   serve            listens for the display's keys as rudolfd does at its start, until ended
 *   put TEXT | now   the desktop asks for a window (wm_put) | what is shown (wm_now)
 *   read NAME        a file of the display's as rudolfd reads it (disp_slurp): its text, or "refused"
 *   ask N [COUNT]    (any user) a request sent to the socket: "sent" or why not */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
int main(int argc, char **argv)
{
	if (argc > 1 && !strcmp(argv[1], "serve")) { mkdir(RUN, 0755); keys_start(); for (;;) { sleep(1); keys_tick(); reap(); } }
	if (argc > 2 && !strcmp(argv[1], "put")) return wm_put(argv[2]) ? 1 : 0;
	if (argc > 1 && !strcmp(argv[1], "now")) { puts(wm_now()); return 0; }
	if (argc > 2 && !strcmp(argv[1], "read")) { char *t = disp_slurp(argv[2]); fputs(t ? t : "refused", stdout); puts(""); return 0; }
	if (argc > 2 && !strcmp(argv[1], "ask")) {
		int s = socket(AF_UNIX, SOCK_DGRAM, 0), n = argc > 3 ? atoi(argv[3]) : 1; struct sockaddr_un a = { .sun_family = AF_UNIX }; snprintf(a.sun_path, sizeof a.sun_path, "%s", DISP_ASK);
		unsigned char b = (unsigned char)atoi(argv[2]); for (int i = 0; i < n; i++) if (sendto(s, &b, 1, 0, (struct sockaddr *)&a, sizeof a) != 1) { puts(strerror(errno)); return 1; }
		puts("sent"); return 0; }
	return 2;
}
