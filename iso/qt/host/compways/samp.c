/* samp SECS X,Y ... : the screen's pixel at each point as often as possible; prints each run of an unchanged set: MS-from-start COUNT colours */
#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
static double now(){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec*1e3+t.tv_nsec/1e6;}
int main(int c,char**v){Display*d=XOpenDisplay(0);double e=atof(v[1])*1e3,t0=now(),t1=0;char last[400]="";long n=0,tot=0;Window r=DefaultRootWindow(d);
while(now()-t0<e){char s[400]="";for(int i=2;i<c;i++){int x,y;sscanf(v[i],"%d,%d",&x,&y);XImage*m=XGetImage(d,r,x,y,1,1,AllPlanes,ZPixmap);char b[16];sprintf(b," %06lx",XGetPixel(m,0,0)&0xffffff);strcat(s,b);XDestroyImage(m);}
tot++;if(strcmp(s,last)){if(n)printf("%8.1f ms %6ld x%s\n",t1,n,last);strcpy(last,s);n=0;t1=now()-t0;}n++;}
printf("%8.1f ms %6ld x%s   (%ld samples)\n",t1,n,last,tot);}
