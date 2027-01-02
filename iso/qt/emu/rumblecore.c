/* 1.6.5 (docs/plan-1.6.5.md Part 16, item 5): a made-up libretro core for Emu's rumble test (never a game): a plain blue picture, no sound, and a
   program that asks for rumble as a game does, for each of two players, by that player's buttons: B held: the strong motor at 40000; A held:
   the weak one in full; Y: the strong one in full, and it stays so until X; L: one frame's knock; R held: the strong one on and off every
   frame. Linked with iso/sys/emu/lr_api.c, as the real cores are (emurumble165_t.js says how). GPL-2.0-or-later. */
#include <stdbool.h>
#include <string.h>
#include "libretro.h"
static retro_environment_t env; static retro_video_refresh_t video; static retro_input_poll_t poll_; static retro_input_state_t st;
static struct retro_rumble_interface ri; static uint32_t pic[320 * 240]; static int keep[2], was[2]; static unsigned n;
void retro_set_environment(retro_environment_t f) { env = f; }
void retro_set_video_refresh(retro_video_refresh_t f) { video = f; }
void retro_set_audio_sample(retro_audio_sample_t f) { (void)f; }
void retro_set_audio_sample_batch(retro_audio_sample_batch_t f) { (void)f; }
void retro_set_input_poll(retro_input_poll_t f) { poll_ = f; }
void retro_set_input_state(retro_input_state_t f) { st = f; }
void retro_init(void) {}
void retro_deinit(void) {}
unsigned retro_api_version(void) { return RETRO_API_VERSION; }
void retro_get_system_info(struct retro_system_info *i) { memset(i, 0, sizeof *i); i->library_name = "rumble test"; i->library_version = "1"; i->valid_extensions = "exe"; i->need_fullpath = true; }
void retro_get_system_av_info(struct retro_system_av_info *i) { memset(i, 0, sizeof *i); i->geometry.base_width = i->geometry.max_width = 320; i->geometry.base_height = i->geometry.max_height = 240; i->timing.fps = 60; i->timing.sample_rate = 44100; }
void retro_set_controller_port_device(unsigned p, unsigned d) { (void)p; (void)d; }
void retro_reset(void) { keep[0] = keep[1] = 0; }
bool retro_load_game(const struct retro_game_info *g) { enum retro_pixel_format f = RETRO_PIXEL_FORMAT_XRGB8888; (void)g; env(RETRO_ENVIRONMENT_SET_PIXEL_FORMAT, &f);
	if (!env(RETRO_ENVIRONMENT_GET_RUMBLE_INTERFACE, &ri)) ri.set_rumble_state = NULL;
	for (int i = 0; i < 320 * 240; i++) pic[i] = 0x2040ff; return true; }
bool retro_load_game_special(unsigned t, const struct retro_game_info *g, size_t k) { (void)t; (void)g; (void)k; return false; }
void retro_unload_game(void) {}
void retro_run(void) {
	poll_(); n++;
	for (int p = 0; p < 2; p++) {
#define B(k) st(p, RETRO_DEVICE_JOYPAD, 0, RETRO_DEVICE_ID_JOYPAD_##k)
		int l = B(L), strong, weak = B(A) ? 65535 : 0;
		if (B(Y)) keep[p] = 1;
		if (B(X)) keep[p] = 0;
		strong = keep[p] ? 65535 : B(B) ? 40000 : (l && !was[p]) ? 50000 : (B(R) && (n & 1)) ? 30000 : 0; was[p] = l;
		if (ri.set_rumble_state) { ri.set_rumble_state(p, RETRO_RUMBLE_STRONG, strong); ri.set_rumble_state(p, RETRO_RUMBLE_WEAK, weak); ri.set_rumble_state(9, RETRO_RUMBLE_STRONG, 65535); }   /* (a port that is not there: refused, and nothing of ours written over) */
	}
	video(pic, 320, 240, 320 * 4);
}
size_t retro_serialize_size(void) { return sizeof keep; }
bool retro_serialize(void *d, size_t k) { if (k < sizeof keep) return false; memcpy(d, keep, sizeof keep); return true; }
bool retro_unserialize(const void *d, size_t k) { if (k < sizeof keep) return false; memcpy(keep, d, sizeof keep); return true; }
void retro_cheat_reset(void) {}
void retro_cheat_set(unsigned i, bool e, const char *c) { (void)i; (void)e; (void)c; }
unsigned retro_get_region(void) { return RETRO_REGION_NTSC; }
void *retro_get_memory_data(unsigned id) { (void)id; return NULL; }
size_t retro_get_memory_size(unsigned id) { (void)id; return 0; }
