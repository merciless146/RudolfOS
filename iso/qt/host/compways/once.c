/* once X Y W H RRGGBB override [secs]: a window with no background, which draws itself 300 ms after it is asked to (an app that is slow) */
#include <X11/Xlib.h>
#include <stdlib.h>
#include <unistd.h>
#include <stdio.h>
int main(int c,char**v){Display*d=XOpenDisplay(0);XSetWindowAttributes a={.background_pixmap=None,.override_redirect=atoi(v[6]),.event_mask=ExposureMask};
Window w=XCreateWindow(d,DefaultRootWindow(d),atoi(v[1]),atoi(v[2]),atoi(v[3]),atoi(v[4]),0,CopyFromParent,InputOutput,CopyFromParent,CWBackPixmap|CWOverrideRedirect|CWEventMask,&a);GC g=XCreateGC(d,w,0,0);XSetForeground(d,g,strtoul(v[5],0,16));
XStoreName(d,w,"once");XMapRaised(d,w);XFlush(d);double t=c>7?atof(v[7]):30;long n=t*100;int due=-1,ex=0;while(n-->0){XEvent e;while(XPending(d)){XNextEvent(d,&e);if(e.type==Expose&&due<0)due=30,ex++;}if(due>=0&&due--==0){XFillRectangle(d,w,g,0,0,5000,5000);XFlush(d);}usleep(10000);}fprintf(stderr,"asked to draw %d times\n",ex);}
