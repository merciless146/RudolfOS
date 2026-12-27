/* d32 FRAME-DEPTH CLIENT-DEPTH: five 1920x1040 frames with a client window inside, as the shell's */
#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <stdlib.h>
#include <unistd.h>
static Window mk(Display*d,Window p,int dep,int w,int h,unsigned long px){XVisualInfo v;XMatchVisualInfo(d,0,dep,TrueColor,&v);XSetWindowAttributes a={.background_pixel=px,.border_pixel=0,.colormap=XCreateColormap(d,DefaultRootWindow(d),v.visual,AllocNone)};return XCreateWindow(d,p,0,0,w,h,0,dep,InputOutput,v.visual,CWBackPixel|CWBorderPixel|CWColormap,&a);}
int main(int c,char**v){Display*d=XOpenDisplay(0);for(int i=0;i<5;i++){Window f=mk(d,DefaultRootWindow(d),atoi(v[1]),1920,1040,0xff203040);Window k=mk(d,f,atoi(v[2]),1900,1000,0xff80a0c0);XMapWindow(d,k);XMapWindow(d,f);}XFlush(d);sleep(60);}
