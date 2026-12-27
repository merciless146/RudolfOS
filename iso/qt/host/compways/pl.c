/* LD_PRELOAD: how long the main thread is away between two waits (its loop's turns): each over 4 ms into $PLOUT as "MS-of-the-day LENGTH" */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <poll.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <sys/syscall.h>
static double now(void){struct timespec t;clock_gettime(CLOCK_REALTIME,&t);return t.tv_sec*1e3+t.tv_nsec/1e6;}
static int (*rp)(struct pollfd*,nfds_t,int);static FILE*f;static double last;static int me=-1;
static void in(void){double n=now();if(last&&n-last>4&&f){fprintf(f,"%.0f %.1f\n",last,n-last);fflush(f);}}
int poll(struct pollfd*p,nfds_t n,int t){if(!rp)rp=dlsym(RTLD_NEXT,"poll");if(me<0){char c[64]="";FILE*q=fopen("/proc/self/comm","r");if(q){if(fgets(c,64,q)){}fclose(q);}me=!strncmp(c,"rudolf-native",13);if(me&&getenv("PLOUT"))f=fopen(getenv("PLOUT"),"a");}
 int mt=me&&n>=3&&syscall(SYS_gettid)==getpid();   /* (GLib's own wait, never one inside a request: those have one or two descriptors) */
 if(!mt)return rp(p,n,t);in();int r=rp(p,n,t);last=now();return r;}
