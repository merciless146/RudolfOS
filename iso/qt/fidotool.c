/* Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 7, "Before the real key"): tests only, never in a release. What a person does
   with a key maker's own tool, for the CanoKey check in QEMU (iso/qt/sb/fidocano164_q.py), through the guest's libfido2:
     fidotool info            every FIDO key found: its path, versions, extensions, options, PIN retries ("hmac-secret" or not)
     fidotool setpin PIN      sets the first key's PIN (a new key: none yet)
     fidotool retries         the first key's PIN retries left
   Built against libfido2 (-lfido2); the guest's libfido2 runs it. */
#include <fido.h>
#include <stdio.h>
#include <string.h>
static int first(char *p, size_t n)
{
	fido_dev_info_t *l = fido_dev_info_new(16); size_t k = 0; int ok = 0;
	if (l && fido_dev_info_manifest(l, 16, &k) == FIDO_OK && k) { snprintf(p, n, "%s", fido_dev_info_path(fido_dev_info_ptr(l, 0))); ok = 1; }
	fido_dev_info_free(&l, 16); return ok;
}
int main(int argc, char **argv)
{
	fido_init(0); char path[256];
	if (argc >= 2 && !strcmp(argv[1], "info")) {
		fido_dev_info_t *l = fido_dev_info_new(16); size_t k = 0;
		if (!l || fido_dev_info_manifest(l, 16, &k) != FIDO_OK) { puts("devices 0"); return 1; }
		printf("devices %zu\n", k);
		for (size_t i = 0; i < k; i++) {
			const fido_dev_info_t *di = fido_dev_info_ptr(l, i); const char *p = fido_dev_info_path(di);
			printf("dev %s %04x:%04x %s %s\n", p, (unsigned)fido_dev_info_vendor(di) & 0xffff, (unsigned)fido_dev_info_product(di) & 0xffff, fido_dev_info_manufacturer_string(di), fido_dev_info_product_string(di));
			fido_dev_t *d = fido_dev_new(); if (!d || fido_dev_open(d, p) != FIDO_OK) { puts("open failed"); continue; }
			printf("fido2 %d\n", fido_dev_is_fido2(d));
			fido_cbor_info_t *ci = fido_cbor_info_new();
			if (fido_dev_get_cbor_info(d, ci) == FIDO_OK) {
				printf("versions"); for (size_t j = 0; j < fido_cbor_info_versions_len(ci); j++) printf(" %s", fido_cbor_info_versions_ptr(ci)[j]); puts("");
				printf("extensions"); for (size_t j = 0; j < fido_cbor_info_extensions_len(ci); j++) printf(" %s", fido_cbor_info_extensions_ptr(ci)[j]); puts("");
				printf("options"); for (size_t j = 0; j < fido_cbor_info_options_len(ci); j++) printf(" %s=%d", fido_cbor_info_options_name_ptr(ci)[j], fido_cbor_info_options_value_ptr(ci)[j]); puts("");
				printf("algorithms"); for (size_t j = 0; j < fido_cbor_info_algorithm_count(ci); j++) printf(" %d", fido_cbor_info_algorithm_cose(ci, j)); puts("");
			} else puts("getinfo failed");
			int r = -1; if (fido_dev_get_retry_count(d, &r) == FIDO_OK) printf("retries %d\n", r);
			fido_cbor_info_free(&ci); fido_dev_close(d); fido_dev_free(&d);
		}
		fido_dev_info_free(&l, 16); return 0;
	}
	if (argc >= 2 && (!strcmp(argv[1], "setpin") || !strcmp(argv[1], "retries"))) {
		if (!first(path, sizeof path)) { puts("no key"); return 1; }
		fido_dev_t *d = fido_dev_new(); if (fido_dev_open(d, path) != FIDO_OK) { puts("open failed"); return 1; }
		int rc, r = -1;
		if (!strcmp(argv[1], "setpin")) { rc = argc >= 3 ? fido_dev_set_pin(d, argv[2], NULL) : FIDO_ERR_INVALID_ARGUMENT; printf("setpin %s\n", fido_strerr(rc)); }
		else { rc = fido_dev_get_retry_count(d, &r); printf("retries %d %s\n", r, fido_strerr(rc)); }
		fido_dev_close(d); fido_dev_free(&d); return rc != FIDO_OK;
	}
	fputs("fidotool info | setpin PIN | retries\n", stderr); return 2;
}
