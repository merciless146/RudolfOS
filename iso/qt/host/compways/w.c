/* w X Y W H RRGGBB override(0/1) [secs]: a plain window */
#include <X11/Xlib.h>
#include <stdlib.h>
#include <unistd.h>
int main(int c,char**v){Display*d=XOpenDisplay(0);XSetWindowAttributes a={.background_pixel=strtoul(v[5],0,16),.override_redirect=atoi(v[6])};
Window w=XCreateWindow(d,DefaultRootWindow(d),atoi(v[1]),atoi(v[2]),atoi(v[3]),atoi(v[4]),0,CopyFromParent,InputOutput,CopyFromParent,CWBackPixel|CWOverrideRedirect,&a);
XStoreName(d,w,"testw");XMapRaised(d,w);XFlush(d);double t=c>7?atof(v[7]):30;long n=t*100;while(n-->0){XEvent e;while(XPending(d))XNextEvent(d,&e);usleep(10000);}}
