/* rudolf-sysbus (1.6.5, docs/plan-1.6.5.md Part 10, item 2): the system D-Bus that Debian's programs see. To read, and nothing else.
 *
 * Rudolf OS's own system bus (BlueZ's and ModemManager's) is root's, and Debian never reaches it. This is not a door to it with a guard: it is a
 * small bus of its own, which answers by itself, from a list of facts, as four services that Linux programs ask:
 *   org.bluez                         the Bluetooth adapter, and the devices that are paired (never the others nearby)
 *   org.freedesktop.NetworkManager    whether there is a network, and by which adapter (never a Wi-Fi network's name, nearby ones, or a password)
 *   org.freedesktop.UDisks2           the drives and their partitions (never what is on them, nor a serial number)
 *   org.freedesktop.login1            the one session there is, the person's own
 * Nothing a program sends here is ever passed on to anything. What would change something, or names anything else, is refused, and why is said in
 * the error the program gets. No name can be taken and no program reaches another one here. (Changes with an administrator's prompt: the same
 * item's second part, through rudolfd.)
 *
 * Two processes, so that the one that reads what Debian's programs send can do nothing else:
 *   "rudolf-sysbus"   speaks with the programs. A user of its own (debbus, 964), no capability, no file, no new socket (Landlock, seccomp). It
 *                     has the socket, the list of facts, and a pipe to the other one, to which it can say two things: "now" and "no longer"
 *   "sysbus-facts"    gathers the facts: /sys, the kernel's routes, and BlueZ's own list over Rudolf OS's bus, to which only root may connect, so
 *                     it is root by its number, with no capability, no file but /sys to read, and no way to start a program. It is sent
 *                     nothing a program wrote. While no program of Debian's is connected it watches nothing and wakes for nothing
 * Both end when Debian does (a pidfd of its first process), and whichever of them ends, the other does.
 *
 * Started by rudolf-debian (rudolf-sysbushook.h) for a signed-in account's Debian:  rudolf-sysbus --serve UID
 *   fd 3: the socket, already listening, placed at Debian's /run/dbus/system_bus_socket; fd 4: the pidfd; UID: the account's number, Debian's 1000
 * Copyright (C) 2027 the Rudolf OS authors. SPDX-License-Identifier: GPL-2.0-or-later */
#define _GNU_SOURCE
#include <ctype.h>
#include <grp.h>
#include <poll.h>
#include <signal.h>
#include <stdarg.h>
#include <sys/resource.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <sys/wait.h>
#include <time.h>
#define BUS "org.freedesktop.DBus"
#define PROPS "org.freedesktop.DBus.Properties"
#define OMAN "org.freedesktop.DBus.ObjectManager"
#define NMN "org.freedesktop.NetworkManager"
#define UDN "org.freedesktop.UDisks2"
#define LGN "org.freedesktop.login1"
#define BZN "org.bluez"
#include "rudolf-confine.h"
#include "rudolf-sysbuswire.h"
#include "rudolf-sysbusfacts.h"

#ifndef SB_UID
#define SB_UID 964              /* debbus (systools/addsysbus.sh) */
#endif
#define SB_CLIENTS 192          /* programs connected at once; the account's may be three quarters of them, so Debian's root finds room */
#define SB_MSG 65536            /* bytes of a program's message: what may be asked here is short */
#define SB_AUTH 4096            /* bytes of a sign-in */
#define SB_OUT (1024 * 1024)    /* bytes that wait for a program that does not read */
#define SB_OUTALL (16 * 1024 * 1024)
#define SB_RULES 4096           /* what all programs together wait for */
#define SB_RULE 1024
#define SB_AUTHMS 30000
#define SB_FACTSMS 5000         /* ms the facts are waited for, then there are none */
#define SB_GUID "52756f6c664f532d73797374656d6275"   /* (an address's id: the same for all, it says nothing of the computer) */

/* ------------------------------------------------------------------ the facts, as they were last told */
typedef struct { const char *name, *uniq, *where; } svc;   /* where: what the person uses instead, said with a refusal */
static const svc SVC[] = {
	{ BZN, ":1.1", "Settings > Bluetooth pairs and connects devices" },
	{ NMN, ":1.2", "Settings > Network connects this computer" },
	{ UDN, ":1.3", "File Explorer opens and ejects drives" },
	{ LGN, ":1.4", "the Start menu restarts and turns off this computer" } };
#define NSVC 4
typedef struct { int s; const char *path, *iface, *prop, *sig, *val; } row;   /* (prop NULL: an interface with nothing in it) */
typedef struct { char *text; row *r; int n, up[NSVC]; const char *om[NSVC]; } snap;
static snap NOW;

/* the gatherer's text (rudolf-sysbusfacts.h says how it is written) as rows. Its lines are grouped: a service's objects, an object's interfaces */
static void snap_read(snap *s, char *t)
{
	memset(s, 0, sizeof *s); s->text = t; int cap = 0, cur = -1; const char *path = NULL, *iface = NULL; char *sv;
	for (char *l = strtok_r(t, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
		if (!*l || l[1] != '\t') continue;
		char *a = l + 2, *b = strchr(a, '\t'), *c = NULL; if (b) { *b++ = 0; if ((c = strchr(b, '\t'))) *c++ = 0; }
		if (*l == 'S') { cur = -1; path = iface = NULL; for (int i = 0; i < NSVC; i++) if (!strcmp(SVC[i].name, a)) cur = i; if (cur >= 0) { s->up[cur] = 1; s->om[cur] = b && *b ? b : NULL; } }
		else if (*l == 'O') { path = a; iface = NULL; }
		else if (cur < 0 || !path) continue;
		else if (*l == 'I' || (*l == 'P' && iface && b && c && val_ok(b))) {
			if (s->n == cap) s->r = xrealloc(s->r, sizeof(row) * (size_t)(cap = cap ? cap * 2 : 128));
			if (*l == 'I') s->r[s->n++] = (row){ cur, path, iface = a, NULL, NULL, NULL };
			else s->r[s->n++] = (row){ cur, path, iface, a, b, c };
		}
	}
}
static void snap_free(snap *s) { free(s->text); free(s->r); memset(s, 0, sizeof *s); }
static const row *row_find(const snap *s, int v, const char *path, const char *iface, const char *prop)
{
	for (int i = 0; i < s->n; i++) { const row *r = &s->r[i]; if (r->s == v && !strcmp(r->path, path) && (!iface || !strcmp(r->iface, iface)) && (prop ? r->prop && !strcmp(r->prop, prop) : 1)) return r; }
	return NULL;
}
/* {prop: variant} of one interface, from row I (its 'I' row) on; in NEWER only what OLD says otherwise. How many */
static int w_props(wb *w, const snap *s, int i, const snap *old)
{
	const row *h = &s->r[i]; warr a = w_arr(w, 8); int n = 0;
	for (i++; i < s->n && s->r[i].prop && s->r[i].s == h->s; i++) {
		const row *r = &s->r[i]; if (old) { const row *o = row_find(old, r->s, r->path, r->iface, r->prop); if (o && !strcmp(o->val, r->val) && !strcmp(o->sig, r->sig)) continue; }
		w_align(w, 8); w_str(w, r->prop); w_var(w, r->sig, r->val); n++;
	}
	w_end(w, a); return n;
}
/* {interface: {prop: variant}} of the object whose first row is I; the row after it */
static int w_ifaces(wb *w, const snap *s, int i)
{
	int v = s->r[i].s; const char *p = s->r[i].path; warr a = w_arr(w, 8);
	for (; i < s->n && s->r[i].s == v && !strcmp(s->r[i].path, p); i++) if (!s->r[i].prop) { w_align(w, 8); w_str(w, s->r[i].iface); w_props(w, s, i, NULL); }
	w_end(w, a); return i;
}

/* ------------------------------------------------------------------ the programs */
typedef struct { int fd, st; unsigned uid; char name[24]; unsigned char *in; size_t il, ic; unsigned char *out; size_t ol; char **rule; int nr; long long born; } cli;
enum { ST_NUL, ST_AUTH, ST_DATA, ST_OK, ST_ON, ST_HELLO };   /* before its first byte; signing in; asked who it is; told yes; messages; has its name */
static cli C[SB_CLIENTS]; static int NC, NRULES; static size_t OUTALL; static unsigned long NEXTNAME = 100; static uint32_t SERIAL; static unsigned ACCT;
static int ready; static uint32_t gen; static long long asked;
static void cli_end(cli *c)
{
	if (c->fd < 0) return;
	close(c->fd); c->fd = -1; free(c->in); c->in = NULL; OUTALL -= c->ol; free(c->out); c->out = NULL; c->ol = 0;
	for (int i = 0; i < c->nr; i++) free(c->rule[i]);
	NRULES -= c->nr; free(c->rule); c->rule = NULL; c->nr = 0;
}
static void cli_send(cli *c, const void *b, size_t n)
{
	if (c->fd < 0) return;
	size_t o = 0;
	if (!c->ol) { ssize_t w; do w = send(c->fd, b, n, MSG_NOSIGNAL | MSG_DONTWAIT); while (w < 0 && errno == EINTR); if (w < 0 && errno != EAGAIN) { cli_end(c); return; } if (w > 0) o = (size_t)w; }
	if (o == n) return;
	n -= o; if (c->ol + n > SB_OUT || OUTALL + n > SB_OUTALL) { cli_end(c); return; }   /* (it asks and does not read) */
	c->out = xrealloc(c->out, c->ol + n); memcpy(c->out + c->ol, (const char *)b + o, n); c->ol += n; OUTALL += n;
}
static void cli_flush(cli *c)
{
	ssize_t w; do w = send(c->fd, c->out, c->ol, MSG_NOSIGNAL | MSG_DONTWAIT); while (w < 0 && errno == EINTR);
	if (w < 0) { if (errno != EAGAIN) cli_end(c); return; }
	memmove(c->out, c->out + w, c->ol - (size_t)w); c->ol -= (size_t)w; OUTALL -= (size_t)w; if (!c->ol) { free(c->out); c->out = NULL; }
}
static void msg_to(cli *c, int type, uint32_t reply, const char *path, const char *iface, const char *member, const char *err, const char *sender, const char *sig, wb *body)
{
	wb m = {0}; w_msg(&m, type, 1, ++SERIAL ? SERIAL : ++SERIAL, reply, path, iface, member, err, c->name[0] ? c->name : NULL, sender, sig, body);
	cli_send(c, m.b, m.n); free(m.b);
}

/* ---- what programs wait for: a rule is key='value',... */
typedef struct { const char *sender, *uniq, *path, *iface, *member, *arg0; } sigd;
/* the next key and value of a rule; 1, 0 at its end, -1 when it is none */
static int rule_next(const char **p, char *k, size_t kn, char *v, size_t vn)
{
	while (**p == ' ' || **p == ',') (*p)++;
	if (!**p) return 0;
	size_t i = 0; while (**p && **p != '=' && **p != ',' && **p != ' ') { if (i + 1 >= kn) return -1; k[i++] = *(*p)++; } k[i] = 0; if (!i || **p != '=') return -1; (*p)++;
	int q = 0; i = 0;
	while (**p && (q || **p != ',')) {
		char ch = *(*p)++; if (ch == '\'') { q = !q; continue; }
		if (!q && ch == '\\' && **p == '\'') ch = *(*p)++;
		if (i + 1 >= vn) return -1;
		v[i++] = ch;
	}
	v[i] = 0; return q ? -1 : 1;
}
static int under(const char *path, const char *ns, char sep) { size_t l = strlen(ns); return !strcmp(ns, "/") || (!strncmp(path, ns, l) && (!path[l] || path[l] == sep)); }
static int rule_ok(const char *r, const sigd *s)   /* (s NULL: is it a rule at all) */
{
	char k[32], v[SB_RULE]; int g;
	while ((g = rule_next(&r, k, sizeof k, v, sizeof v)) > 0) {
		if (!s) { if (!strcmp(k, "type") && strcmp(v, "signal") && strcmp(v, "method_call") && strcmp(v, "method_return") && strcmp(v, "error")) return 0; continue; }
		if (!strcmp(k, "type") ? strcmp(v, "signal") : !strcmp(k, "sender") ? strcmp(v, s->sender) && strcmp(v, s->uniq) : !strcmp(k, "interface") ? strcmp(v, s->iface) :
		    !strcmp(k, "member") ? strcmp(v, s->member) : !strcmp(k, "path") ? strcmp(v, s->path) : !strcmp(k, "path_namespace") ? !under(s->path, v, '/') :
		    !strcmp(k, "destination") ? 1 : !strcmp(k, "arg0") ? !s->arg0 || strcmp(v, s->arg0) : !strcmp(k, "arg0namespace") ? !s->arg0 || !under(s->arg0, v, '.') : 0) return 0;
		/* (any other key, arg1 and on: taken as said; a program looks at what it gets) */
	}
	return g == 0;
}
static void emit(int v, const char *path, const char *iface, const char *member, const char *arg0, const char *sig, wb *body)
{
	sigd s = { v < 0 ? BUS : SVC[v].name, v < 0 ? BUS : SVC[v].uniq, path, iface, member, arg0 };
	for (int i = 0; i < NC; i++) { cli *c = &C[i]; if (c->fd < 0 || c->st != ST_HELLO) continue; for (int k = 0; k < c->nr; k++) if (rule_ok(c->rule[k], &s)) { msg_to(c, 4, 0, path, iface, member, NULL, s.uniq, sig, body); break; } }
}
/* the facts have changed: what is different is told to who waits for it, as the services themselves would */
static void tell(const snap *o, const snap *n)
{
	wb w = {0};
	for (int v = 0; v < NSVC; v++) if (o->up[v] != n->up[v]) { w.n = 0; w_str(&w, SVC[v].name); w_str(&w, o->up[v] ? SVC[v].uniq : ""); w_str(&w, n->up[v] ? SVC[v].uniq : ""); emit(-1, "/org/freedesktop/DBus", BUS, "NameOwnerChanged", SVC[v].name, "sss", &w); }
	for (int i = 0; i < o->n;) {   /* objects that are gone */
		const row *r = &o->r[i]; int v = r->s, j = i, gone = n->up[v] && !row_find(n, v, r->path, NULL, NULL);
		w.n = 0; w_str(&w, r->path); warr a = w_arr(&w, 4); for (; j < o->n && o->r[j].s == v && !strcmp(o->r[j].path, r->path); j++) if (!o->r[j].prop) w_str(&w, o->r[j].iface);
		w_end(&w, a); i = j; if (!gone) continue;
		if (o->om[v]) emit(v, o->om[v], OMAN, "InterfacesRemoved", r->path, "oas", &w);
		if (!strncmp(r->path, "/org/freedesktop/NetworkManager/Devices/", 40)) { w.n = 0; w_str(&w, r->path); emit(v, "/org/freedesktop/NetworkManager", NMN, "DeviceRemoved", r->path, "o", &w); }
	}
	for (int i = 0; i < n->n;) {
		const row *r = &n->r[i]; int v = r->s, j = i;
		if (!o->up[v]) { i++; continue; }   /* (the service itself is new: whoever wants its objects asks for them) */
		if (!row_find(o, v, r->path, NULL, NULL)) {
			w.n = 0; w_str(&w, r->path); i = w_ifaces(&w, n, i); if (n->om[v]) emit(v, n->om[v], OMAN, "InterfacesAdded", r->path, "oa{sa{sv}}", &w);
			if (!strncmp(r->path, "/org/freedesktop/NetworkManager/Devices/", 40)) { w.n = 0; w_str(&w, r->path); emit(v, "/org/freedesktop/NetworkManager", NMN, "DeviceAdded", r->path, "o", &w); }
			continue;
		}
		for (; j < n->n && n->r[j].s == v && !strcmp(n->r[j].path, r->path); j++) {
			if (n->r[j].prop) continue;
			w.n = 0; w_str(&w, n->r[j].iface); int k = w_props(&w, n, j, o); warr a = w_arr(&w, 4);
			for (int q = 0; q < o->n; q++) { const row *x = &o->r[q]; if (x->s == v && x->prop && !strcmp(x->path, r->path) && !strcmp(x->iface, n->r[j].iface) && !row_find(n, v, x->path, x->iface, x->prop)) { w_str(&w, x->prop); k++; } }
			w_end(&w, a); if (k) emit(v, r->path, PROPS, "PropertiesChanged", n->r[j].iface, "sa{sv}as", &w);
			if (k && !strcmp(n->r[j].iface, NMN)) { const row *a1 = row_find(o, v, r->path, NMN, "State"), *b1 = row_find(n, v, r->path, NMN, "State");
				if (a1 && b1 && strcmp(a1->val, b1->val)) { w.n = 0; w_u32(&w, (uint32_t)strtoul(b1->val, NULL, 10)); emit(v, r->path, NMN, "StateChanged", NULL, "u", &w); } }
		}
		i = j;
	}
	free(w.b);
}

/* ------------------------------------------------------------------ one question and its answer */
typedef struct { cli *c; const dmsg *m; int v; } q;   /* v: the service asked, -1 the bus itself */
static void answer(q *a, const char *sig, wb *w) { if (!(a->m->flags & 1)) msg_to(a->c, 2, a->m->serial, NULL, NULL, NULL, NULL, a->v < 0 ? BUS : SVC[a->v].uniq, sig, w); }
static void refuse(q *a, const char *err, const char *fmt, ...)
{
	if (a->m->flags & 1) return;
	char t[400]; va_list ap; va_start(ap, fmt); vsnprintf(t, sizeof t, fmt, ap); va_end(ap);
	char e[100]; snprintf(e, sizeof e, BUS ".Error.%s", err); wb w = {0}; w_str(&w, t); msg_to(a->c, 3, a->m->serial, NULL, NULL, NULL, e, a->v < 0 ? BUS : SVC[a->v].uniq, "s", &w); free(w.b);
}
static void denied(q *a)
{
	if (a->v < 0) refuse(a, "AccessDenied", "Refused by Rudolf OS: the system bus in Debian is there to read; no program can take a name on it, watch others or change it");
	else refuse(a, "AccessDenied", "Refused by Rudolf OS: a Linux program can read this here, not change it; %s", SVC[a->v].where);
}
static int is(const dmsg *m, const char *iface, const char *member) { return !strcmp(m->member, member) && (!m->iface || !strcmp(m->iface, iface)); }
static int name_svc(const char *n) { for (int i = 0; n && i < NSVC; i++) if (NOW.up[i] && (!strcmp(n, SVC[i].name) || !strcmp(n, SVC[i].uniq))) return i; return -1; }
/* a program's number as Debian has it */
static uint32_t in_debian(unsigned u) { return u == ACCT ? 1000 : u >= 200000 && u < 265536 ? u - 200000 : 65534; }

static void bus_call(q *a)
{
	const dmsg *m = a->m; wb w = {0}; cli *c = a->c; rd r = { m->body, m->blen, 0, m->le, 0 }; const char *s = NULL;
	if (m->sig[0] == 's') s = r_str(&r);
	if (!strcmp(m->member, "Hello") && (!m->iface || !strcmp(m->iface, BUS))) {
		if (c->st == ST_HELLO) { refuse(a, "Failed", "Hello was said already"); return; }
		c->st = ST_HELLO; snprintf(c->name, sizeof c->name, ":1.%lu", NEXTNAME++); w_str(&w, c->name); answer(a, "s", &w);
		msg_to(c, 4, 0, "/org/freedesktop/DBus", BUS, "NameAcquired", NULL, BUS, "s", &w); free(w.b); return;
	}
	if (c->st != ST_HELLO) { refuse(a, "AccessDenied", "Hello comes first"); return; }
	if (is(m, BUS, "ListNames") || is(m, BUS, "ListActivatableNames")) {
		warr l = w_arr(&w, 4); w_str(&w, BUS); if (m->member[4] == 'N') { for (int i = 0; i < NSVC; i++) if (NOW.up[i]) { w_str(&w, SVC[i].name); w_str(&w, SVC[i].uniq); } w_str(&w, c->name); }
		w_end(&w, l); answer(a, "as", &w);
	} else if (is(m, BUS, "GetId")) { w_str(&w, SB_GUID); answer(a, "s", &w); }
	else if (is(m, BUS, "AddMatch") || is(m, BUS, "RemoveMatch")) {
		if (!s || !rule_ok(s, NULL)) refuse(a, "MatchRuleInvalid", "not a rule");
		else if (m->member[0] == 'A') {
			if (NRULES >= SB_RULES || c->nr >= SB_RULES / 8 || strlen(s) >= SB_RULE) refuse(a, "LimitsExceeded", "too many rules, or one that is too long");
			else { c->rule = xrealloc(c->rule, sizeof(char *) * (size_t)(c->nr + 1)); if (!(c->rule[c->nr] = strdup(s))) _exit(1); c->nr++; NRULES++; answer(a, "", NULL); }
		} else {
			int i = 0; while (i < c->nr && strcmp(c->rule[i], s)) i++;
			if (i == c->nr) refuse(a, "MatchRuleNotFound", "no such rule"); else { free(c->rule[i]); c->rule[i] = c->rule[--c->nr]; NRULES--; answer(a, "", NULL); }
		}
	} else if (is(m, BUS, "NameHasOwner") && s) { w_u32(&w, name_svc(s) >= 0 || !strcmp(s, BUS) || !strcmp(s, c->name)); answer(a, "b", &w); }
	else if (is(m, BUS, "GetNameOwner") && s) {
		int i = name_svc(s); const char *o = i >= 0 ? SVC[i].uniq : !strcmp(s, BUS) || !strcmp(s, c->name) ? s : NULL;
		if (o) { w_str(&w, o); answer(a, "s", &w); } else refuse(a, "NameHasNoOwner", "no such name here");
	} else if (is(m, BUS, "StartServiceByName") && s) { if (name_svc(s) >= 0 || !strcmp(s, BUS)) { w_u32(&w, 2); answer(a, "u", &w); } else refuse(a, "ServiceUnknown", "Not on Debian's system bus in Rudolf OS"); }
	else if ((is(m, BUS, "GetConnectionUnixUser") || is(m, BUS, "GetConnectionCredentials")) && s) {
		int own = !strcmp(s, c->name); if (!own && name_svc(s) < 0 && strcmp(s, BUS)) refuse(a, "NameHasNoOwner", "no such name here");
		else { uint32_t u = own ? in_debian(c->uid) : 0; if (!strcmp(m->member, "GetConnectionUnixUser")) { w_u32(&w, u); answer(a, "u", &w); }
			else { warr l = w_arr(&w, 8); char t[16]; snprintf(t, sizeof t, "%u", u); w_align(&w, 8); w_str(&w, "UnixUserID"); w_var(&w, "u", t); w_end(&w, l); answer(a, "a{sv}", &w); } }
	} else if (is(m, BUS, "GetConnectionUnixProcessID")) refuse(a, "UnixProcessIdUnknown", "not told here");
	else if (is(m, PROPS, "GetAll") || is(m, PROPS, "Get")) {
		int all = m->member[3] == 'A'; const char *p = all ? NULL : m->sig[1] == 's' ? r_str(&r) : NULL; static const char *const F[] = { "Features", "Interfaces" };
		if (!s || (!all && !p)) { refuse(a, "InvalidArgs", "an interface and a property"); return; }
		warr l = {0}; int n = 0; if (all) l = w_arr(&w, 8);
		for (int i = 0; i < 2 && (!*s || !strcmp(s, BUS)); i++) { if (!all && strcmp(p, F[i])) continue; if (all) { w_align(&w, 8); w_str(&w, F[i]); } w_var(&w, "as", ""); n++; }
		if (all) w_end(&w, l);
		if (all || n) answer(a, all ? "a{sv}" : "v", &w); else refuse(a, "UnknownProperty", "no such property");
	} else if (is(m, "org.freedesktop.DBus.Peer", "Ping")) answer(a, "", NULL);
	else if (is(m, BUS, "ReloadConfig")) answer(a, "", NULL);   /* (there is none to read again: packages' installations ask for it, and would show an error each time) */
	else if (is(m, "org.freedesktop.DBus.Introspectable", "Introspect")) { w_str(&w, "<node><interface name=\"" BUS "\"/><interface name=\"" PROPS "\"/></node>"); answer(a, "s", &w); }
	else denied(a);
	free(w.b);
}
/* login1's own names for "mine" */
static const char *path_of(int v, const char *p)
{
	static const char *const A[][2] = { { "session/self", "session/_31" }, { "session/auto", "session/_31" }, { "user/self", "user/_1000" }, { "seat/self", "seat/seat0" }, { "seat/auto", "seat/seat0" } };
	static char t[64]; const char *b = "/org/freedesktop/login1/"; size_t l = strlen(b); if (v != 3 || strncmp(p, b, l)) return p;
	for (int i = 0; i < 5; i++) if (!strcmp(p + l, A[i][0])) { snprintf(t, sizeof t, "%s%s", b, A[i][1]); return t; }
	return p;
}
static void introspect(q *a, const char *path)
{
	wb x = {0}, w = {0}; size_t l = strlen(path); int any = 0; if (l == 1) l = 0;
	w_txt(&x, "<!DOCTYPE node PUBLIC \"-//freedesktop//DTD D-BUS Object Introspection 1.0//EN\" \"http://www.freedesktop.org/standards/dbus/1.0/introspect.dtd\">\n<node>");
	if (NOW.om[a->v] && !strcmp(NOW.om[a->v], path)) { any = 1; w_txt(&x, "<interface name=\"" OMAN "\"><method name=\"GetManagedObjects\"><arg name=\"objects\" type=\"a{oa{sa{sv}}}\" direction=\"out\"/></method></interface>"); }
	for (int i = 0; i < NOW.n; i++) {
		const row *r = &NOW.r[i]; if (r->s != a->v || strcmp(r->path, path)) continue;
		if (!r->prop) { if (any > 1) w_txt(&x, "</interface>"); any = 2; w_txt(&x, "<interface name=\"%s\">", r->iface); } else w_txt(&x, "<property name=\"%s\" type=\"%s\" access=\"read\"/>", r->prop, r->sig);
	}
	if (any > 1) w_txt(&x, "</interface><interface name=\"" PROPS "\"/>");
	const char *last = ""; size_t ll = 0;
	for (int i = 0; i < NOW.n; i++) {   /* the next step of each path below this one, once (they come grouped) */
		const row *r = &NOW.r[i]; if (r->s != a->v || r->prop || strncmp(r->path, path, l) || r->path[l] != '/' || !r->path[l + 1]) continue;
		const char *n = r->path + l + 1; size_t nl = strcspn(n, "/"); if (nl == ll && !strncmp(n, last, nl)) continue;
		last = n; ll = nl; any |= 1; w_txt(&x, "<node name=\"%.*s\"/>", (int)nl, n);
	}
	w_txt(&x, "</node>\n"); if (any) { w_str(&w, (char *)x.b); answer(a, "s", &w); } else refuse(a, "UnknownObject", "no such object");
	free(x.b); free(w.b);
}
static void w_paths(wb *w, int v, const char *iface) { warr l = w_arr(w, 4); for (int i = 0; i < NOW.n; i++) if (NOW.r[i].s == v && !NOW.r[i].prop && !strcmp(NOW.r[i].iface, iface)) w_str(w, NOW.r[i].path); w_end(w, l); }
#define SESS "/org/freedesktop/login1/session/_31"
/* the services' own questions (not their properties): 1 answered. Those that only ask are here; every other one is a change, or not known */
static int ask_own(q *a, const char *path)
{
	const dmsg *m = a->m; wb w = {0}; const char *sig = NULL; rd r = { m->body, m->blen, 0, m->le, 0 }; const char *s = m->sig[0] == 's' ? r_str(&r) : NULL; uint32_t u = m->sig[0] == 'u' ? r_u32(&r) : 0; const row *x;
	if (a->v == 1 && !strcmp(path, "/org/freedesktop/NetworkManager")) {
		if (is(m, NMN, "GetDevices") || is(m, NMN, "GetAllDevices")) { w_paths(&w, 1, NMN ".Device"); sig = "ao"; }
		else if ((is(m, NMN, "state") || is(m, NMN, "CheckConnectivity")) && (x = row_find(&NOW, 1, path, NMN, *m->member == 's' ? "State" : "Connectivity"))) { w_u32(&w, (uint32_t)strtoul(x->val, NULL, 10)); sig = "u"; }
		else if (is(m, NMN, "GetPermissions")) { warr l = w_arr(&w, 8); w_end(&w, l); sig = "a{ss}"; }
		else if (is(m, NMN, "GetDeviceByIpIface") && s) {
			for (int i = 0; i < NOW.n && !sig; i++) { x = &NOW.r[i]; if (x->s == 1 && x->prop && !strcmp(x->prop, "Interface") && !strcmp(x->val, s)) { w_str(&w, x->path); sig = "o"; } }
			if (!sig) { refuse(a, "Failed", "no such network adapter"); return 1; }
		}
	} else if (a->v == 1 && !strcmp(path, "/org/freedesktop/NetworkManager/Settings") && is(m, NMN ".Settings", "ListConnections")) { warr l = w_arr(&w, 4); w_end(&w, l); sig = "ao"; }
	else if (a->v == 2 && !strcmp(path, "/org/freedesktop/UDisks2/Manager")) {
		if (is(m, UDN ".Manager", "GetBlockDevices")) { w_paths(&w, 2, UDN ".Block"); sig = "ao"; } else if (is(m, UDN ".Manager", "GetDrives")) { w_paths(&w, 2, UDN ".Drive"); sig = "ao"; }
	} else if (a->v == 3 && !strcmp(path, "/org/freedesktop/login1") && (!m->iface || !strcmp(m->iface, LGN ".Manager"))) {
		const char *k = m->member; static const char *const CAN[] = { "CanPowerOff", "CanReboot", "CanHalt", "CanSuspend", "CanHibernate", "CanHybridSleep", "CanSuspendThenHibernate", NULL };
		for (int i = 0; CAN[i]; i++) if (!strcmp(k, CAN[i])) { w_str(&w, "no"); sig = "s"; }   /* (a program here may not) */
		if (sig) {}
		else if (!strcmp(k, "ListSessions")) { warr l = w_arr(&w, 8); w_align(&w, 8); w_str(&w, "1"); w_u32(&w, 1000); w_str(&w, "rudolf"); w_str(&w, "seat0"); w_str(&w, SESS); w_end(&w, l); sig = "a(susso)"; }
		else if (!strcmp(k, "ListUsers")) { warr l = w_arr(&w, 8); w_align(&w, 8); w_u32(&w, 1000); w_str(&w, "rudolf"); w_str(&w, "/org/freedesktop/login1/user/_1000"); w_end(&w, l); sig = "a(uso)"; }
		else if (!strcmp(k, "ListSeats")) { warr l = w_arr(&w, 8); w_align(&w, 8); w_str(&w, "seat0"); w_str(&w, "/org/freedesktop/login1/seat/seat0"); w_end(&w, l); sig = "a(so)"; }
		else if (!strcmp(k, "ListInhibitors")) { warr l = w_arr(&w, 8); w_end(&w, l); sig = "a(ssssuu)"; }
		else if ((!strcmp(k, "GetSession") && s && (!strcmp(s, "1") || !strcmp(s, "self") || !strcmp(s, "auto") || !*s)) || (!strcmp(k, "GetSessionByPID") && m->sig[0] == 'u')) { w_str(&w, SESS); sig = "o"; }
		else if ((!strcmp(k, "GetUser") && m->sig[0] == 'u' && u == 1000) || (!strcmp(k, "GetUserByPID") && m->sig[0] == 'u')) { w_str(&w, "/org/freedesktop/login1/user/_1000"); sig = "o"; }
		else if (!strcmp(k, "GetSeat") && s && (!strcmp(s, "seat0") || !strcmp(s, "self") || !strcmp(s, "auto") || !*s)) { w_str(&w, "/org/freedesktop/login1/seat/seat0"); sig = "o"; }
		else if (!strncmp(k, "Get", 3)) { refuse(a, "UnknownObject", "no such session, user or seat here"); return 1; }
	}
	if (sig) answer(a, sig, &w);
	free(w.b); return !!sig;
}
static void svc_call(q *a)
{
	const dmsg *m = a->m; wb w = {0}; rd r = { m->body, m->blen, 0, m->le, 0 }; const char *path = path_of(a->v, m->path);
	if (is(m, "org.freedesktop.DBus.Peer", "Ping")) { answer(a, "", NULL); return; }
	if (is(m, "org.freedesktop.DBus.Introspectable", "Introspect")) { introspect(a, path); return; }
	if (is(m, OMAN, "GetManagedObjects")) {
		if (!NOW.om[a->v] || strcmp(path, NOW.om[a->v])) { refuse(a, "UnknownMethod", "the list of objects is not kept here"); return; }
		warr l = w_arr(&w, 8); for (int i = 0; i < NOW.n;) { if (NOW.r[i].s != a->v) { i++; continue; } w_align(&w, 8); w_str(&w, NOW.r[i].path); i = w_ifaces(&w, &NOW, i); } w_end(&w, l);
		answer(a, "a{oa{sa{sv}}}", &w); free(w.b); return;
	}
	if (!row_find(&NOW, a->v, path, NULL, NULL)) { refuse(a, "UnknownObject", "no such object"); return; }
	if (is(m, PROPS, "GetAll") && m->sig[0] == 's') {
		const char *f = r_str(&r); int i = 0; if (f && *f) while (i < NOW.n && !(NOW.r[i].s == a->v && !NOW.r[i].prop && !strcmp(NOW.r[i].path, path) && !strcmp(NOW.r[i].iface, f))) i++; else i = NOW.n;
		if (i == NOW.n) refuse(a, "InvalidArgs", "no such interface"); else { w_props(&w, &NOW, i, NULL); answer(a, "a{sv}", &w); }
	} else if (is(m, PROPS, "Get") && m->sig[0] == 's' && m->sig[1] == 's') {
		const char *f = r_str(&r), *p = r_str(&r); const row *x = f && p ? row_find(&NOW, a->v, path, *f ? f : NULL, p) : NULL;
		if (!x) refuse(a, "UnknownProperty", "no such property here"); else { w_var(&w, x->sig, x->val); answer(a, "v", &w); }
	} else if (!ask_own(a, path)) denied(a);
	free(w.b);
}
static void handle(cli *c, const dmsg *m)
{
	if (m->type != 1) return;   /* (an answer nobody asked for, or a signal: no program reaches another here) */
	q a = { c, m, -1 };
	if (!m->dest || !strcmp(m->dest, BUS)) { bus_call(&a); return; }
	if (c->st != ST_HELLO) { refuse(&a, "AccessDenied", "Hello comes first"); return; }
	if ((a.v = name_svc(m->dest)) >= 0) { svc_call(&a); return; }
	refuse(&a, "ServiceUnknown", "Not on Debian's system bus in Rudolf OS: Bluetooth, the network, drives and the session can be read here");
}

/* ------------------------------------------------------------------ the sign-in. Who a program is, the kernel says; the number it gives is Debian's */
static void say(cli *c, const char *t) { cli_send(c, t, strlen(t)); }
static int auth_line(cli *c, char *l)   /* -1: not a program that speaks D-Bus */
{
	int yes = 0;
	if (!strcmp(l, "BEGIN")) { if (c->st != ST_OK) return -1; c->st = ST_ON; return 0; }
	if (c->st == ST_DATA && !strncmp(l, "DATA", 4) && (!l[4] || l[4] == ' ')) yes = 1;
	else if (!strncmp(l, "AUTH EXTERNAL ", 14) && c->st != ST_OK) yes = 1;
	else if (!strcmp(l, "AUTH EXTERNAL") && c->st != ST_OK) { c->st = ST_DATA; say(c, "DATA\r\n"); }
	else if (!strncmp(l, "AUTH", 4) || !strcmp(l, "CANCEL")) { c->st = ST_AUTH; say(c, "REJECTED EXTERNAL\r\n"); }
	else if (!strncmp(l, "NEGOTIATE_UNIX_FD", 17)) say(c, "ERROR no files are handed over here\r\n");
	else say(c, "ERROR not understood\r\n");
	if (yes) { c->st = ST_OK; say(c, "OK " SB_GUID "\r\n"); }
	return 0;
}
/* what has come in, as far as it is whole */
static void cli_work(cli *c)
{
	size_t p = 0;
	while (c->fd >= 0 && p < c->il) {
		unsigned char *b = c->in + p; size_t n = c->il - p;
		if (c->st == ST_NUL) { if (*b) { cli_end(c); return; } c->st = ST_AUTH; p++; continue; }
		if (c->st < ST_ON) {
			unsigned char *e = memmem(b, n, "\r\n", 2); if (!e) { if (n > SB_AUTH) cli_end(c); break; }
			*e = 0; if (e - b > SB_AUTH || memchr(b, 0, (size_t)(e - b)) || auth_line(c, (char *)b)) { cli_end(c); return; }
			p += (size_t)(e - b) + 2; continue;
		}
		if (!ready) break;   /* (the facts are on their way) */
		long l = m_len(b, n); if (!l) break;
		if (l < 0 || l > SB_MSG) { cli_end(c); return; }
		if ((size_t)l > n) break;
		dmsg m; if (m_read(&m, b, (size_t)l)) { cli_end(c); return; }
		handle(c, &m); p += (size_t)l;
	}
	if (c->fd < 0) return;
	memmove(c->in, c->in + p, c->il - p); c->il -= p; if (!c->il) { free(c->in); c->in = NULL; c->ic = 0; }
}
static void cli_read(cli *c)
{
	size_t max = SB_MSG + 4096; if (c->il >= max) return;   /* (held back while the facts are on their way) */
	if (c->ic - c->il < 4096) c->in = xrealloc(c->in, c->ic = c->il + 8192 > max ? max : c->il + 8192);
	ssize_t g; do g = recv(c->fd, c->in + c->il, c->ic - c->il, MSG_DONTWAIT); while (g < 0 && errno == EINTR);   /* (files sent along are dropped by the kernel: none is asked for) */
	if (g < 0 && errno == EAGAIN) return;
	if (g <= 0) { cli_end(c); return; }
	c->il += (size_t)g; cli_work(c);
}
static void cli_new(int l)
{
	int f = accept4(l, NULL, NULL, SOCK_CLOEXEC | SOCK_NONBLOCK); if (f < 0) return;
	struct ucred u; socklen_t ul = sizeof u; int i = 0, mine = 0, all = 0; if (getsockopt(f, SOL_SOCKET, SO_PEERCRED, &u, &ul)) { close(f); return; }
	for (int k = 0; k < NC; k++) if (C[k].fd >= 0) { all++; mine += C[k].uid == u.uid; }
	while (i < NC && C[i].fd >= 0) i++;
	if (all >= SB_CLIENTS || mine >= SB_CLIENTS * 3 / 4) { close(f); return; }
	if (i == NC) NC++;
	memset(&C[i], 0, sizeof C[i]); C[i].fd = f; C[i].uid = u.uid; C[i].born = sb_ms();
}

/* ------------------------------------------------------------------ the process that speaks with the programs */
static const int SERVE_CALLS[] = { SYS_read, SYS_recvfrom, SYS_sendto, SYS_write, SYS_close, SYS_accept4, SYS_getsockopt, SYS_ppoll, SYS_clock_gettime, SYS_brk, SYS_mmap, SYS_munmap,
	SYS_mremap, SYS_madvise, SYS_rt_sigreturn, SYS_restart_syscall, SYS_exit, SYS_exit_group, SYS_futex,
#ifdef SYS_poll
	SYS_poll,
#endif
};
static int serve_walls(void)
{
	struct rlimit z = { 0, 0 }, d = { 128 << 20, 128 << 20 }; setrlimit(RLIMIT_CORE, &z); setrlimit(RLIMIT_DATA, &d);
	if (cf_caps_bound(0) || setgroups(0, NULL) || setresgid(SB_UID, SB_UID, SB_UID) || setresuid(SB_UID, SB_UID, SB_UID) || !setresuid(0, 0, 0) || cf_caps(0)) return -1;
	prctl(PR_SET_DUMPABLE, 0); if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) return -1;
	if (cf_landlock(NULL, 0, "", CF_SCOPE_ABSTRACT | CF_SCOPE_SIGNAL, 1, NULL) < 0) return -1;
	return cf_seccomp(SERVE_CALLS, (int)(sizeof SERVE_CALLS / sizeof *SERVE_CALLS), NULL, 0, 1, CF_ON);
}
static void facts_take(int f)   /* a piece of what the gatherer sends: its length, which question it answers, the text */
{
	static uint32_t h[2]; static size_t n; static char *t; ssize_t g;
	if (n < sizeof h) g = recv(f, (char *)h + n, sizeof h - n, MSG_DONTWAIT); else g = recv(f, t + (n - sizeof h), h[0] - (n - sizeof h), MSG_DONTWAIT);
	if (g < 0 && (errno == EAGAIN || errno == EINTR)) return;
	if (g <= 0) _exit(0);
	n += (size_t)g; if (n == sizeof h) { if (!h[0] || h[0] > SF_MAX) _exit(1); t = xrealloc(NULL, (size_t)h[0] + 1); return; }
	if (n < sizeof h + h[0]) return;
	t[h[0]] = 0; n = 0; char *mine = t; t = NULL; if (h[1] != gen) { free(mine); return; }   /* (for programs that have gone again) */
	snap nw, old = NOW; snap_read(&nw, mine); NOW = nw; if (ready) tell(&old, &nw); snap_free(&old);
	if (!ready) { ready = 1; for (int i = 0; i < NC; i++) if (C[i].fd >= 0) cli_work(&C[i]); }
}
static int serve(int l, int life, int facts)
{
	static struct pollfd p[SB_CLIENTS + 3]; int active = 0; if (serve_walls()) { fprintf(stderr, "rudolf-sysbus: could not be confined (%s)\n", strerror(errno)); return 1; }
	for (;;) {
		int n = 0, wait = -1; long long now = sb_ms();
		p[0] = (struct pollfd){ l, POLLIN, 0 }; p[1] = (struct pollfd){ life, POLLIN, 0 }; p[2] = (struct pollfd){ facts, POLLIN, 0 };
		while (NC && C[NC - 1].fd < 0) NC--;
		for (int i = 0; i < NC; i++) {
			if (C[i].fd >= 0 && C[i].st < ST_ON) { if (now - C[i].born > SB_AUTHMS) cli_end(&C[i]); else if (wait < 0 || wait > 1000) wait = 1000; }
			n += C[i].fd >= 0; p[3 + i] = (struct pollfd){ C[i].fd, (short)((C[i].il < SB_MSG + 4096 ? POLLIN : 0) | (C[i].ol ? POLLOUT : 0)), 0 };
		}
		if (!active && n) { active = 1; ready = 0; gen++; asked = now; if (send(facts, "A", 1, MSG_NOSIGNAL) != 1) _exit(1); }
		if (active && !n) { active = ready = 0; gen++; if (send(facts, "I", 1, MSG_NOSIGNAL) != 1) _exit(1); snap_free(&NOW); }
		if (active && !ready) { if (now - asked > SB_FACTSMS) { ready = 1; for (int i = 0; i < NC; i++) if (C[i].fd >= 0) cli_work(&C[i]); continue; } if (wait < 0 || wait > 500) wait = 500; }
		int had = NC; if (poll(p, (nfds_t)(3 + had), wait) < 0) { if (errno == EINTR) continue; _exit(1); }
		if (p[1].revents) _exit(0);   /* Debian has ended */
		if (p[2].revents) facts_take(facts);
		for (int i = 0; i < had; i++) { if (C[i].fd >= 0 && C[i].fd == p[3 + i].fd && p[3 + i].revents & POLLOUT) cli_flush(&C[i]); if (C[i].fd >= 0 && p[3 + i].revents & (POLLIN | POLLHUP | POLLERR)) cli_read(&C[i]); }
		if (p[0].revents & POLLIN) cli_new(l);
	}
}
#ifndef SB_NOMAIN
int main(int argc, char **argv)
{
	struct stat st; int s[2];
	if (argc != 3 || strcmp(argv[1], "--serve") || !(ACCT = (unsigned)strtoul(argv[2], NULL, 10)) || fstat(3, &st) || !S_ISSOCK(st.st_mode) || fcntl(4, F_GETFD) < 0) { fprintf(stderr, "rudolf-sysbus: started by rudolf-debian\n"); return 2; }
	signal(SIGPIPE, SIG_IGN); fcntl(3, F_SETFD, FD_CLOEXEC); fcntl(4, F_SETFD, FD_CLOEXEC);
	if (socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, s)) return 1;
	pid_t p = fork(); if (p < 0) return 1;
	if (!p) { close(3); close(4); close(s[0]); prctl(PR_SET_NAME, "sysbus-facts"); return gather(s[1]); }
	close(s[1]); return serve(3, 4, s[0]);
}
#endif
