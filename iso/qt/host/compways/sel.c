/* sel: owns _NET_WM_CM_S0 (says "a compositor is here"), nothing else */
#include <X11/Xlib.h>
#include <unistd.h>
int main(){Display*d=XOpenDisplay(0);Window w=XCreateSimpleWindow(d,DefaultRootWindow(d),-5,-5,1,1,0,0,0);XSetSelectionOwner(d,XInternAtom(d,"_NET_WM_CM_S0",0),w,CurrentTime);XSync(d,0);XClientMessageEvent m={.type=ClientMessage,.window=DefaultRootWindow(d),.message_type=XInternAtom(d,"MANAGER",0),.format=32};m.data.l[1]=XInternAtom(d,"_NET_WM_CM_S0",0);m.data.l[2]=w;XSendEvent(d,DefaultRootWindow(d),0,StructureNotifyMask,(XEvent*)&m);XFlush(d);for(;;){XEvent e;XNextEvent(d,&e);}}
