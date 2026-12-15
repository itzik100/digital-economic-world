#include "../game-client-unreal/Source/MyProject/CoastModel.h"
#include <cassert>
#include <cstdio>
int main(){
    for(int hz:{30,60,90,120,240}){
        Coast::Drive d;
        assert(!d.pay());
        int i=0;
        while(!d.ready() && i<40*hz){d.step(1./hz,1,0,false);++i;}
        assert(d.ready() && d.speed==0 && d.litres<12);
        const int cost=d.quote();
        auto poor=d;poor.funds=cost-1;
        assert(!poor.pay() && poor.fee==0 && poor.litres==d.litres);
        assert(d.pay() && d.litres==60 && d.funds==60000-cost);
        assert(d.merchant+d.fee==cost && d.fee==(cost+50)/100 && !d.pay());
        printf("%d Hz arrival %.2fs at %.2f,%.2f m | cents %d + %d\n",hz,i/double(hz),d.x,d.y,d.merchant,d.fee);
        for(int j=0;j<20*hz;j++)d.step(1./hz,1,0,false);
        assert(d.x>490 && d.x<=497 && d.speed==0);
    }
    Coast::Drive d;d.step(.01,1,1,false);assert(!d.assisted && d.y>2.6);
    d.step(.01,0,0,true);assert(d.speed==0);
}
