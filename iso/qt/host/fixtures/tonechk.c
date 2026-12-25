#include <stdio.h>
#include <stdlib.h>
#include <math.h>
/* tonechk FILE: s16le 44100 stereo, 440 then 660 Hz: seconds, breaks in each channel, first distances between breaks */
int main(int c,char**v){FILE*f=fopen(v[1],"rb");static short b[44100*2*60];size_t n=fread(b,4,44100*60,f);double C[2]={2*cos(2*M_PI*440/44100),2*cos(2*M_PI*660/44100)};
 for(int h=0;h<2;h++){long a=-1,z=-1;for(size_t i=0;i<n;i++)if(abs(b[2*i+h])>30){if(a<0)a=i;z=i;}if(a<0){printf("silent ");continue;}
  int k=0;long last=-9,prev=0,zeros=0;char d[400]="";int dl=0;for(long i=a+2;i<=z;i++){double m=1e9;for(int j=0;j<2;j++){double e=fabs(b[2*i+h]-C[j]*b[2*i-2+h]+b[2*i-4+h]);if(e<m)m=e;}
   if(b[2*i+h]==0&&b[2*i-2+h]==0&&b[2*i-4+h]==0)zeros++;
   if(m>12){if(i-last>3){k++;if(dl<300)dl+=sprintf(d+dl,"%ld ",i-a-prev);prev=i-a;}last=i;}}
  printf("%s sec %.3f breaks %d zeros %ld gaps %s| ",h?"R":"L",(z-a)/44100.,k,zeros,d);}
 puts("");}
