#pragma once
#include <cmath>
#include <algorithm>

namespace Coast {
constexpr double Start=12, Pump=437, Length=500;
struct Drive {
    // Metres, seconds, radians. Positive lateral coordinate is to the driver's right.
    double x=Start, y=2.6, speed=0, angle=0, litres=12;
    int funds=60000, merchant=0, fee=0; // GEN cents
    bool assisted=true, parked=false, filled=false;
    double distance() const { return std::hypot(x-Pump,y-10.5); }
    bool ready() const {return distance()<4.4 && std::abs(speed)<.12 && !filled;}
    int quote() const {return int(std::round((60-litres)*1000));}
    bool pay() {
        const int cost=quote();
        if(!ready() || cost<=0 || cost>funds)return false;
        funds-=cost;
        fee+=(cost+50)/100;
        merchant+=cost-(cost+50)/100;
        litres=60;
        filled=true;
        parked=false;
        return true;
    }
    void step(double dt,double throttle,double steer,bool brake) {
        if(std::abs(steer)>.05)assisted=false;
        if(throttle<0)parked=false;
        if(parked)return;
        if(brake || throttle==0 || litres<=0) {
            double loss=(brake?14:4)*dt;
            speed-=std::clamp(speed,-loss,loss);
        } else speed=std::clamp(speed+throttle*dt*(speed*throttle<0?12:5),-6.,22.);
        if(assisted && speed>0) {
            const double t=std::clamp((x-370)/50.,0.,1.);
            const double target=2.6+5*t*t*(3-2*t)*std::clamp((460-x)/20.,0.,1.);
            angle+=dt*6*(std::atan((target-y)*.16)-angle);
            if(!filled && x>390) speed=std::min(speed,std::sqrt(10*std::max(.1,Pump-x)));
        } else angle+=dt*steer*std::clamp(speed*.24,-1.15,1.15);
        double nx=x+speed*dt*std::cos(angle), ny=y+speed*dt*std::sin(angle);
        if(nx<3 || nx>Length-3 || ny< -4.6 || ny>(nx>393 && nx<470?8.6:4.6)){
            speed=0; return;
        }
        x=nx;y=ny;litres=std::max(0.,litres-std::abs(speed)*dt*.004);
        if(!filled && speed>0 && distance()<3.15) { parked=true; speed=0; }
    }
};
}
