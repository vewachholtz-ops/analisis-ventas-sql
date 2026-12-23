// Luz del relieve: sombra suave del sol y cielo visible (oclusión) sobre una grilla de alturas en metros.
// uso: luz alturas.f32 ancho alto mpp_x(archivo por fila) mpp_y azimut elevacion exageracion salida.f32 (2 canales: sol, cielo)
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <pthread.h>
static float *H,*O,*MX; static int W,A; static float my,az,el,ex; static int hilos=2;
static inline float en(float x,float y){ if(x<0)x=0; if(y<0)y=0; if(x>W-1.001f)x=W-1.001f; if(y>A-1.001f)y=A-1.001f; int i=(int)x,j=(int)y; float fx=x-i,fy=y-j; const float*p=H+(size_t)j*W+i; return (p[0]*(1-fx)+p[1]*fx)*(1-fy)+(p[W]*(1-fx)+p[W+1]*fx)*fy; }
static void* trabaja(void*arg){ long k=(long)arg;
  for(int j=k;j<A;j+=hilos){ float mx=MX[j];
    for(int i=0;i<W;i++){
      float h=H[(size_t)j*W+i]*ex; if(h<0)h=0;
      // normal
      float hx=(en(i+1,j)-en(i-1,j))*ex/(2*mx), hy=(en(i,j+1)-en(i,j-1))*ex/(2*my);
      float nl=1/sqrtf(hx*hx+hy*hy+1); float nx=-hx*nl, ny=-hy*nl, nz=nl; // y hacia el sur
      float sx=sinf(az)*cosf(el), sy=-cosf(az)*cosf(el), sz=sinf(el);
      float d=nx*sx+ny*sy+nz*sz; if(d<0)d=0;
      // sombra: el sol tiene ancho; se mira el horizonte hacia el sol
      float dx=sinf(az), dy=-cosf(az), hor=-1; float t=1.2f;
      while(t<150){ float x=i+dx*t*(my/mx), y=j+dy*t; if(x<0||y<0||x>=W-1||y>=A-1)break; float dist=t*my; float e=(en(x,y)*ex-h)/dist; if(e>hor)hor=e; t*=1.09f; }
      float ts=tanf(el), an=0.13f; float s=(ts-hor)/an*0.5f+0.5f; if(s<0)s=0; if(s>1)s=1; s=s*s*(3-2*s);
      // cielo visible: 16 rumbos
      float c=0; for(int q=0;q<16;q++){ float a=q*(float)M_PI/8+0.2f, ux=cosf(a), uy=sinf(a), m=0; for(float r=1.5f;r<64;r*=1.45f){ float x=i+ux*r*(my/mx), y=j+uy*r; if(x<0||y<0||x>=W-1||y>=A-1)break; float e=(en(x,y)*ex-h)/(r*my); if(e>m)m=e; } c+=1-m/sqrtf(1+m*m); }
      c/=16; O[2*((size_t)j*W+i)]=d*s; O[2*((size_t)j*W+i)+1]=c;
    } } return 0; }
int main(int n,char**v){ W=atoi(v[2]);A=atoi(v[3]); my=atof(v[5]); az=atof(v[6])*M_PI/180; el=atof(v[7])*M_PI/180; ex=atof(v[8]);
  H=malloc(sizeof(float)*(size_t)W*A); O=malloc(sizeof(float)*2*(size_t)W*A); MX=malloc(sizeof(float)*A);
  FILE*f=fopen(v[1],"rb"); if(fread(H,4,(size_t)W*A,f)!=(size_t)W*A) return 1; fclose(f); f=fopen(v[4],"rb"); if(fread(MX,4,A,f)!=(size_t)A) return 2; fclose(f);
  pthread_t th[16]; for(long k=0;k<hilos;k++)pthread_create(&th[k],0,trabaja,(void*)k); for(int k=0;k<hilos;k++)pthread_join(th[k],0);
  f=fopen(v[9],"wb"); fwrite(O,4,2*(size_t)W*A,f); fclose(f); return 0; }
