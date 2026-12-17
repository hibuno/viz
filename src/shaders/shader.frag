#version 300 es
precision highp float;
uniform vec2 u_res;
uniform float u_time, u_bass, u_has_bg, u_has_logo, u_bg_aspect, u_logo_aspect;
uniform vec4 u_peaks;
uniform float variation, u_phase;
uniform bool u_dust;
in float opacity;
in vec2 streak;
uniform sampler2D u_text;
uniform float u_wide, style, flatShape, mirrorCount, inward, resolution, intensity, diameter, rotation, posX, posY;
uniform float wide, bounce, shake, drift, spin, glow, zoom, blur, darkness, bgMode, reflection, showLogo;
uniform float spacing, layerCount;
uniform float particleEffect;
uniform vec4 layers[7];
uniform vec3 sky, ground, tint;
uniform sampler2D u_spec, u_bg, u_logo;
out vec4 o;

void main(){
    if(u_dust){
        // Soft core and halo, stretching into the wind on stronger hits.
        vec2 d=(gl_PointCoord-.5)*2.;
        float speed=length(streak);
        vec2 perpendicular=vec2(-streak.y,streak.x)/max(.001,speed);
        d+=perpendicular*dot(d,perpendicular)*speed;
        float r=length(d);
        float alpha=(1.-smoothstep(.09,.52,r))+.22*(1.-smoothstep(.22,1.,r));
        if(particleEffect==1.) alpha=exp(-5.*r*r)*(1.-smoothstep(.72,1.,r));
        if(particleEffect==2.) alpha=(1.-smoothstep(.12,.64,r))*(1.-smoothstep(.6,1.,abs(d.x)));
        if(particleEffect==3.){
            vec2 p=abs(d);
            float rays=min(p.x,p.y)*3.3+max(p.x,p.y)*.56;
            alpha=(1.-smoothstep(.06,.44,rays))*(1.-smoothstep(.63,1.,r));
        }
        o=vec4(tint,clamp(alpha*opacity,0.,1.));
        return;
    }
    float scale=min(u_res.y,u_res.x*1.26);
    float bass=min(1.,mix(u_bass,u_wide,wide)*intensity);
    vec2 screen=gl_FragCoord.xy/u_res-.5;
    vec2 p=screen*u_res/scale;
    vec2 rumble=shake*bass*bass*.009*vec2(sin(u_time*47.),cos(u_time*53.));
    p+=rumble;
    float aspect=u_res.x/u_res.y/max(.01,u_bg_aspect);
    vec2 uv=p*scale/u_res*min(vec2(aspect,1./aspect),1.)*(.98-.045*bass*zoom);
    if(reflection>.5) uv.x=-abs(uv.x);
    if(reflection>1.5) uv.y=abs(uv.y);
    vec3 col=bgMode<.5 && u_has_bg>.5 ? textureLod(u_bg,uv+.5,blur).rgb : mix(ground,sky,bgMode>1.5 ? screen.y+.5 : 1.);
    col*=darkness*(1.-.68*smoothstep(.18,.75,length(screen)));
    vec2 offset=vec2(posX,posY)*u_res/scale+drift*.035*vec2(sin(u_time*.61),cos(u_time*.45));
    p-=offset;
    float theta=rotation+spin*u_time;
    vec2 q=mat2(cos(theta),-sin(theta),sin(theta),cos(theta))*p;
    float px=1./scale;
    float r=length(q);
    bool flatMode=flatShape>.5;
    vec2 margin=.475*u_res/scale-abs(offset-rumble);
    // Reserve space for the wave when a large logo bounces in portrait.
    // Explicitly positioning the centre off-frame is still allowed.
    float budget=max(.05,min(margin.x,margin.y));
    float resting=.179*diameter;
    float base=resting+min(max(0.,budget-resting-.035),resting*.17*bass*bounce);
    float turn=flatMode ? q.x/(.84*diameter*u_res.x/scale)+.5 : atan(q.x,-q.y)/6.2831853;
    float dir=1.-2.*inward;
    float y=flatMode ? q.y*dir : (r-base)*dir;
    // Fit the whole envelope, never individual tips. Every sample keeps
    // its relative height even when a loud transient would exceed the frame.
    float room=flatMode ? max(.08,margin.y) : budget-base;
    if(!flatMode && inward>.5) room=base*(showLogo>.5 ? .62 : 1.);
    room=max(.01,room-.012);
    if((!flatMode || (turn>=0. && turn<=1.)) && y>-.075 && y<room+.16){
        bool discrete=style==1. || style==2.;
        float count=resolution*(flatMode ? 1. : 2.);
        float cell=turn*count;
        float t=discrete ? round(cell)/count : turn;
        // Odd radial counts need a closed repeat rather than half a
        // reflected section ending abruptly at the top of the circle.
        bool repeatArc=!flatMode && (mirrorCount==1. || mirrorCount==3.);
        float a=repeatArc ? fract(t*mirrorCount) : abs(fract(t*mirrorCount*.5+.5)*2.-1.);
        if(flatMode && mirrorCount==1.) a=t;
        float seam=repeatArc ? smoothstep(0.,.07,min(a,1.-a)) : 1.;
        // Keep the left/right pairing, but let the lower pair (or outer
        // sections of a flat wave) lag and lean independently of the top.
        float sector=cos(6.2831853*t);
        float lag=mirrorCount>2. ? variation*smoothstep(-.6,.6,sector) : 0.;
        float sway=sin(u_phase*.77+sector*2.4);
        a+=variation*a*(1.-a)*(.21*sway+.13*sin(9.*a-u_phase));
        float x=(a*255.+.5)/256.;
        vec4 profile=flatMode ? vec4(0,1,0,0) : vec4(1,0,0,0);
        if(style==1.) profile=vec4(0,0,1,0);
        if(style==2.) profile=vec4(0,0,0,1);
        if(style==3.) profile=mix(profile,profile.yxzw,.24);
        float face=dot(texture(u_spec,vec2(x,(.5+2.6*lag)/7.)),profile);
        float tangent=abs(cell-round(cell))*(flatMode ? .84*diameter*u_res.x/scale : 6.2831853*r)/count;
        float spread=layerCount>1. ? spacing*(.041+.062*bass) : 0.;
        float accent=1.-variation*(.11+.11*sin(13.*a+u_phase*1.1+sector))-.34*lag*(.5+.5*sway);
        float gain=intensity*(flatMode ? 1.6 : 1.);
        float ratio=dot(u_peaks,profile)*(.115+spread)*gain/room;
        gain*=accent*seam/pow(1.+pow(ratio,6.),1./6.);
        for(int i=6;i>=0;i--){
            if(float(i)>=layerCount) continue;
            float l=float(i)/max(1.,layerCount-1.);
            float delay=float(i)+2.6*lag*(1.-float(i)/6.);
            float echo=dot(texture(u_spec,vec2(x,(delay+.5)/7.)),profile);
            float v=mix(face,echo,.76);
            float lift=v*(.115+l*spread)*gain;
            float edge=.007+lift;
            float d=y-edge;
            float mask=max(d,-y-.003);
            if(style==1.) mask=max(mask,(abs(cell-round(cell))-.34)/count);
            if(style==2.) mask=length(vec2(tangent,d))-.004;
            if(style==3.) mask=abs(d)-.0025;
            if(float(i)==layerCount-1.) col+=glow*layers[i].a*mix(vec3(.78,.83,1.),layers[i].rgb,smoothstep(.01,.09,lift))*(.28+.28*bass)*exp(-abs(d)*42.);
            col=mix(col,layers[i].rgb,layers[i].a*(1.-smoothstep(-px,px,mask)));
        }
    }
    if(!flatMode && showLogo>.5){
        float discRadius=base*(1.-.62*inward);
        vec2 luv=p/(discRadius*2.)*max(vec2(1./max(.01,u_logo_aspect),u_logo_aspect),1.)+.5;
        vec4 logo=u_has_logo>.5 ? texture(u_logo,luv) : vec4(0.);
        vec3 disc=vec3(.025,.018,.055)+vec3(.05,.014,.07)*pow(min(1.,r/discRadius),3.);
        col=mix(col,mix(disc,logo.rgb,logo.a),1.-smoothstep(discRadius-px,discRadius+px,r));
    }
    vec4 text=texture(u_text,screen+.5);
    o=vec4(mix(col,text.rgb,text.a),1.);
}
