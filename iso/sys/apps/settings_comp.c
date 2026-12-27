/*
 * rudolf-settings: Display Properties › Screen › "Use the desktop's compositor" (1.6.5, docs/plan-1.6.5.md Part 11, item 4, task CS).
 * On the Native desktop alone: Chromium mode and Lite draw their own fades in one window, and have no compositor to turn off (the page has
 * no such row). Not in this program at all while compswitch.h's COMP_CORE is 0.
 *   - the check box is the account's setting ("compos", kept at once as Tablet mode is, with every other setting of the account);
 *   - under it, how it stands, read from the kernel's word, root's file and ~/.rudolf-comp (comp_look: only looked at, this program runs
 *     as the desktop's user), and after a failure why, in plain words, and "Try again" (comp_again, then the setting kept, which has the
 *     desktop start it with no restart);
 *   - looked at again for some seconds after a press, and when the window gets the keyboard; never otherwise: nothing wakes for it.
 * Its words are here in the desktop's nine languages: the page, whose tables rui_tr() reads, has none of them. GPL-2.0-or-later.
 */
#include "settings.h"
#include "settings_comp.h"
#if COMP_CORE
enum { T_ROW, T_WHAT, T_ON, T_WAIT, T_NEXT, T_OFF, T_COMPUTER, T_REFUSED, T_STATE, T_ITSELF, T_FAULT, T_STUCK, T_BLACK, T_START, T_MEMORY, T_AFTER, T_NEXTSTART, T_TWICE, T_UNKEPT, T_N };
static const char *const LG[] = { "en", "es", "pt", "fr", "de", "ru", "zh", "ja", "ko" };
#define NL ((int)G_N_ELEMENTS(LG))
/* (each row one string, its languages in LG's order with a zero byte between: a table of 180 pointers cost 5 KB of Settings' budget) */
static const char *const T[T_N] = {
	[T_ROW] = "Use the desktop's compositor\0" "Usar el compositor del escritorio\0" "Usar o compositor da área de trabalho\0"
		"Utiliser le compositeur du bureau\0" "Den Compositor des Desktops verwenden\0" "Использовать композитор рабочего стола\0" "使用桌面合成器\0"
		"デスクトップのコンポジターを使う\0" "데스크톱 컴포지터 사용",
	[T_WHAT] = "It draws fading and see-through effects. Turn it off if the screen flickers or looks wrong.\0"
		"Dibuja los efectos de fundido y transparencia. Desactívalo si la pantalla parpadea o se ve mal.\0"
		"Desenha os efeitos de esmaecimento e transparência. Desative-o se a tela piscar ou parecer errada.\0"
		"Il dessine les effets de fondu et de transparence. Désactivez-le si l’écran scintille ou s’affiche mal.\0"
		"Er zeichnet Überblendungen und Durchsichtiges. Schalten Sie ihn aus, wenn der Bildschirm flackert oder falsch aussieht.\0"
		"Он рисует плавное появление и прозрачность. Выключите его, если экран мерцает или выглядит неправильно.\0" "它绘制淡入淡出和透明效果。如果屏幕闪烁或显示不正常，请将其关闭。\0"
		"フェードや半透明の効果を描きます。画面がちらつく、または表示がおかしいときはオフにしてください。\0" "페이드와 투명 효과를 그립니다. 화면이 깜박이거나 이상하게 보이면 끄세요.",
	[T_ON] = "It is on.\0" "Está activado.\0" "Está ativado.\0" "Il est activé.\0" "Er ist an.\0" "Он включён.\0" "已开启。\0" "オンです。\0" "켜져 있습니다.",
	[T_WAIT] = "It is starting…\0" "Se está iniciando…\0" "Está iniciando…\0" "Il démarre…\0" "Er startet…\0" "Он запускается…\0" "正在启动…\0" "開始しています…\0"
		"시작하는 중…",
	[T_NEXT] = "It has not started. The desktop tries it again at its next start.\0"
		"No se ha iniciado. El escritorio lo intentará en su próximo inicio.\0" "Não iniciou. A área de trabalho tentará na próxima inicialização.\0"
		"Il n’a pas démarré. Le bureau réessaiera à son prochain démarrage.\0"
		"Er ist nicht gestartet. Der Desktop versucht es beim nächsten Start wieder.\0"
		"Он не запустился. Рабочий стол попробует снова при следующем запуске.\0" "尚未启动。桌面下次启动时会再试。\0" "まだ開始していません。デスクトップの次の起動時にもう一度試します。\0"
		"시작되지 않았습니다. 데스크톱이 다음에 시작할 때 다시 시도합니다.",
	[T_OFF] = "It is off: no fading or see-through effects.\0" "Está desactivado: sin efectos de fundido ni transparencia.\0"
		"Está desativado: sem efeitos de esmaecimento e transparência.\0" "Il est désactivé : pas d’effets de fondu ni de transparence.\0"
		"Er ist aus: keine Überblendungen, nichts Durchsichtiges.\0" "Он выключен: без плавного появления и прозрачности.\0" "已关闭：没有淡入淡出和透明效果。\0"
		"オフです。フェードや半透明の効果はありません。\0" "꺼져 있습니다. 페이드와 투명 효과가 없습니다.",
	[T_COMPUTER] = "It is turned off for this whole computer:\0" "Está desactivado en todo este equipo:\0" "Está desativado em todo este computador:\0"
		"Il est désactivé pour tout cet ordinateur :\0" "Er ist für diesen ganzen Computer ausgeschaltet:\0" "Он выключен для всего этого компьютера:\0"
		"已在整台电脑上关闭：\0" "このコンピューター全体でオフになっています：\0" "이 컴퓨터 전체에서 꺼져 있습니다:",
	[T_REFUSED] = "It is not used: another program draws the screen, or this computer's graphics cannot do it.\0"
		"No se usa: otro programa dibuja la pantalla, o los gráficos de este equipo no lo permiten.\0"
		"Não é usado: outro programa desenha a tela, ou os gráficos deste computador não permitem.\0"
		"Il n’est pas utilisé : un autre programme dessine l’écran, ou l’affichage de cet ordinateur ne le permet pas.\0"
		"Er wird nicht verwendet: Ein anderes Programm zeichnet den Bildschirm, oder die Grafik dieses Computers kann es nicht.\0"
		"Он не используется: экран рисует другая программа, или графика компьютера этого не умеет.\0" "未使用：另一个程序正在绘制屏幕，或此电脑的显卡不支持。\0"
		"使われていません。別のプログラムが画面を描いているか、グラフィックスが対応していません。\0" "사용되지 않습니다. 다른 프로그램이 화면을 그리고 있거나 그래픽이 지원하지 않습니다.",
	[T_STATE] = "It is off: its note of last time could not be read.\0" "Está desactivado: no se pudo leer su nota de la última vez.\0"
		"Está desativado: não foi possível ler sua nota da última vez.\0" "Il est désactivé : sa note de la dernière fois est illisible.\0"
		"Er ist aus: Seine Notiz vom letzten Mal konnte nicht gelesen werden.\0" "Он выключен: не удалось прочитать его запись о прошлом разе.\0"
		"已关闭：无法读取上次的记录。\0" "オフです。前回の記録を読み取れませんでした。\0" "꺼져 있습니다. 지난번 기록을 읽을 수 없습니다.",
	[T_ITSELF] = "Rudolf OS turned it off.\0" "Rudolf OS lo desactivó.\0" "O Rudolf OS o desativou.\0" "Rudolf OS l’a désactivé.\0"
		"Rudolf OS hat ihn ausgeschaltet.\0" "Rudolf OS выключила его.\0" "Rudolf OS 已将其关闭。\0" "Rudolf OS がオフにしました。\0" "Rudolf OS가 껐습니다.",
	[T_FAULT] = "It ended by a fault.\0" "Terminó por un error.\0" "Terminou por uma falha.\0" "Il s’est arrêté à cause d’une erreur.\0"
		"Er wurde durch einen Fehler beendet.\0" "Он завершился из-за сбоя.\0" "它因故障而结束。\0" "障害のため終了しました。\0" "오류로 종료되었습니다.",
	[T_STUCK] = "It stopped drawing.\0" "Dejó de dibujar.\0" "Parou de desenhar.\0" "Il a cessé de dessiner.\0" "Er hat aufgehört zu zeichnen.\0"
		"Он перестал рисовать.\0" "它停止了绘制。\0" "描画が止まりました。\0" "그리기를 멈췄습니다.",
	[T_BLACK] = "The screen stayed black.\0" "La pantalla se quedó en negro.\0" "A tela ficou preta.\0" "L’écran est resté noir.\0"
		"Der Bildschirm blieb schwarz.\0" "Экран оставался чёрным.\0" "屏幕一直是黑的。\0" "画面が黒いままでした。\0" "화면이 검은 상태로 남았습니다.",
	[T_START] = "It did not get through its first seconds.\0" "No superó sus primeros segundos.\0" "Não passou dos primeiros segundos.\0"
		"Il n’a pas passé ses premières secondes.\0" "Er kam nicht über die ersten Sekunden hinaus.\0" "Он не проработал и первых секунд.\0" "它没能撑过最初几秒。\0"
		"最初の数秒で止まりました。\0" "처음 몇 초를 넘기지 못했습니다.",
	[T_MEMORY] = "It took too much memory.\0" "Usó demasiada memoria.\0" "Usou memória demais.\0" "Il a utilisé trop de mémoire.\0"
		"Er brauchte zu viel Arbeitsspeicher.\0" "Он занял слишком много памяти.\0" "它占用了过多内存。\0" "メモリを使いすぎました。\0" "메모리를 너무 많이 사용했습니다.",
	[T_AFTER] = "It is tried once more at the start after the next one.\0" "Se intentará una vez más en el arranque posterior al próximo.\0"
		"Será tentado mais uma vez na inicialização depois da próxima.\0" "Il sera réessayé une fois au démarrage qui suit le prochain.\0"
		"Beim übernächsten Start wird es noch einmal versucht.\0" "Ещё одна попытка будет при запуске после следующего.\0" "再下一次开机时会再试一次。\0"
		"次の次の起動時にもう一度試します。\0" "다음다음 시작 때 한 번 더 시도합니다.",
	[T_NEXTSTART] = "It is tried once more at the next start.\0" "Se intentará una vez más en el próximo arranque.\0"
		"Será tentado mais uma vez na próxima inicialização.\0" "Il sera réessayé une fois au prochain démarrage.\0"
		"Beim nächsten Start wird es noch einmal versucht.\0" "Ещё одна попытка будет при следующем запуске.\0" "下次开机时会再试一次。\0" "次の起動時にもう一度試します。\0"
		"다음 시작 때 한 번 더 시도합니다.",
	[T_TWICE] = "It failed twice in a row, so it stays off until you try it again or Rudolf OS is updated.\0"
		"Falló dos veces seguidas: seguirá desactivado hasta que lo intentes de nuevo o se actualice Rudolf OS.\0"
		"Falhou duas vezes seguidas: fica desativado até você tentar de novo ou o Rudolf OS ser atualizado.\0"
		"Il a échoué deux fois de suite : il reste désactivé jusqu’à ce que vous réessayiez ou que Rudolf OS soit mis à jour.\0"
		"Das geschah zweimal hintereinander. Er bleibt aus, bis Sie es erneut versuchen oder Rudolf OS aktualisiert wird.\0"
		"Это второй сбой подряд: он останется выключенным, пока вы не попробуете снова или Rudolf OS не обновится.\0" "已连续失败两次，在您重试或 Rudolf OS 更新之前会保持关闭。\0"
		"2回続けて失敗したため、もう一度試すか Rudolf OS が更新されるまでオフのままです。\0" "두 번 연속 실패하여 다시 시도하거나 Rudolf OS가 업데이트될 때까지 꺼져 있습니다.",
	[T_UNKEPT] = "That could not be saved. Nothing was changed.\0" "No se pudo guardar. No se cambió nada.\0"
		"Não foi possível salvar. Nada foi alterado.\0" "Impossible d’enregistrer. Rien n’a été modifié.\0"
		"Das konnte nicht gespeichert werden. Nichts wurde geändert.\0" "Не удалось сохранить. Ничего не изменено.\0" "无法保存。未做任何更改。\0"
		"保存できませんでした。何も変更されていません。\0" "저장할 수 없습니다. 변경된 것이 없습니다.",
};
static int lg(void) { for (int i = 1; i < NL; i++) if (!strcmp(RUI.lang, LG[i])) return i; return 0; }
static const char *tx(int k) { const char *t = T[k]; for (int i = lg(); i > 0; i--) t += strlen(t) + 1; return t; }

static GtkWidget *CK, *MSG, *AGAIN; static guint TICK; static int LEFT, SHOWN = -1;
static int chosen(void) { RuiJ *o = set_stored(), *v = rui_jprop(o, "compos"); int a = rui_jtype(v) == 1 ? rui_jval(v) != 0 : -1; rui_jfree(o); return a; }
static int row_shown(void) { return !strcmp(set_engine_now(), "native"); }
/* how it stands, in words; *again: "Try again" belongs beside it; *busy: it is on its way */
static char *how(int a, int *again, int *busy)
{
	const char *why = "", *sp = lg() == 6 || lg() == 7 ? "" : " "; int n = 0, is = comp_look(a, &why, &n), w = comp_why(why); *again = 0; *busy = is == COMP_NEXT || is == COMP_STARTING;
	if (is == COMP_ON) return g_strdup(tx(T_ON));
	if (is == COMP_STARTING || (is == COMP_NEXT && LEFT > 0)) return g_strdup(tx(T_WAIT));
	if (is == COMP_NEXT) return g_strdup(tx(T_NEXT));
	int k = -1;
	switch (w) {
	case CW_KERNEL: return g_strconcat(tx(T_COMPUTER), sp, "rudolf.nocomp", NULL);
	case CW_FILE: return g_strconcat(tx(T_COMPUTER), sp, COMP_OFFFILE, NULL);
	case CW_REFUSED: return g_strdup(tx(T_REFUSED));
	case CW_STATE: *again = 1; return g_strdup(tx(T_STATE));
	case CW_CRASH: case CW_ERROR: k = T_FAULT; break;
	case CW_HANG: case CW_SLOW: k = T_STUCK; break;
	case CW_BLACK: k = T_BLACK; break;
	case CW_START: k = T_START; break;
	case CW_MEMORY: k = T_MEMORY; break;
	default: return g_strdup(tx(T_OFF));
	}
	CompState s; *again = 1; int rest = comp_read(&s) == 1 ? s.rest : 0;
	return g_strjoin(sp, tx(T_ITSELF), tx(k), tx(n >= COMP_FAILS_MAX ? T_TWICE : rest > 0 ? T_AFTER : T_NEXTSTART), NULL);
}
static int show_now(void)
{
	int again, busy; char *t = how(chosen(), &again, &busy);
	if (MSG) { p_text_set(MSG, t); set_note("compos: %s%s", t, again ? " | again" : ""); }
	if (AGAIN && again != SHOWN) { SHOWN = again; gtk_widget_set_visible(AGAIN, again); p_relayout(); }
	g_free(t); return busy;
}
/* (after a press: once a second until it is settled, 15 times at most; it is confirmed about 3 s after its start, and given up in 13) */
static gboolean tick(gpointer d) { (void)d; if (LEFT > 0) LEFT--; int busy = MSG && show_now(); if (busy && LEFT > 0) return G_SOURCE_CONTINUE; TICK = 0; LEFT = 0; return G_SOURCE_REMOVE; }
static void watch(int on) { if (TICK) g_source_remove(TICK); TICK = 0; LEFT = on ? 15 : 0; show_now(); if (on) TICK = g_timeout_add_seconds(1, tick, NULL); }
static int keep(int on)
{
	/* (its own note first: once the setting is kept the desktop looks at it. comp_again() does nothing when nothing failed) */
	int bad = on && comp_again(); const char *K[1] = { "compos" }, *V[1] = { on ? "true" : "false" };
	if (!bad) bad = set_store(K, V, 1) != 200;
	if (bad && MSG) { p_text_set(MSG, tx(T_UNKEPT)); set_note("compos: not kept"); }
	return !bad;
}
static void on_ck(int on, void *d) { (void)d; if (keep(on)) watch(on); else rui_check_set(CK, !on); }
static void on_again(GtkButton *b, gpointer d) { (void)b; (void)d; if (!keep(1)) return; rui_check_set(CK, 1); watch(1); }
/* (the window has the keyboard again: it may have failed meanwhile) */
static gboolean on_focus(GtkWidget *w, GdkEventFocus *e, gpointer d) { (void)w; (void)e; (void)d; if (MSG && !TICK) show_now(); return FALSE; }
static double again_lay(void *d, double x, double y, double w) { (void)d; (void)w; if (!AGAIN || SHOWN != 1) return 0; p_place(AGAIN, x, y + 6, 0, 0); return 6 + p_nat_h(AGAIN); }
static void row_gone(GtkWidget *w, gpointer d) { (void)w; (void)d; if (TICK) g_source_remove(TICK); TICK = 0; LEFT = 0; MSG = CK = AGAIN = NULL; SHOWN = -1; }
void comp_row(void)
{
	if (!row_shown()) return;
	int a = chosen(), again, busy, w; const char *why = ""; comp_look(1, &why, NULL); w = comp_why(why); char *t = how(a, &again, &busy);
	CK = p_check(tx(T_ROW), a < 0 ? COMP_CORE >= 2 : a, on_ck, NULL); p_label_named("compos", CK);
	if (*why && w <= CW_FILE) gtk_widget_set_sensitive(CK, FALSE);   /* (nothing here can turn it on: said under it) */
	p_msg(tx(T_WHAT), 2); MSG = p_msg(t, 2); g_free(t); g_signal_connect(MSG, "destroy", G_CALLBACK(row_gone), NULL);
	AGAIN = rui_button("Try again", 0); g_signal_connect(AGAIN, "clicked", G_CALLBACK(on_again), NULL); p_put(AGAIN); p_label_named("composagain", AGAIN); p_custom(again_lay, NULL, 0, 0);
	static int f; if (!f++) g_signal_connect(SW->win, "focus-in-event", G_CALLBACK(on_focus), NULL);
	SHOWN = again; gtk_widget_set_no_show_all(AGAIN, TRUE); gtk_widget_set_visible(AGAIN, again);
}
void comp_row_reset(void) { const char *K[1] = { "compos" }, *V[1] = { NULL }; if (!strcmp(set_page(), "disp") && row_shown() && chosen() >= 0) set_store(K, V, 1); }
const char *comp_row_find(void) { return row_shown() ? tx(T_ROW) : NULL; }
#endif
