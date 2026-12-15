"""Independently verify an exported RiseLedger report with integer arithmetic."""
import json
from pathlib import Path
import sys

def require(ok,why):
    if not ok:
        raise ValueError(why)

def verify_segment(s,e,k):
    h=s["heights"]
    n=len(h)
    require(n and all(type(v) is int and abs(v)<=10**8 for v in h),"invalid elevation")
    omitted=s["omit"]
    use=[True]*n
    if omitted is not None:
        first,size=omitted
        require(first>=1 and first+size<n and 1<=size<=k,"illegal deletion")
        use[first:first+size]=[False]*size
    z=s["z"]
    require(len(z)==n,"profile size")
    require(all((type(z[i]) is int and abs(z[i]-h[i])<=e) if use[i] else z[i] is None
                for i in range(n)),"profile outside intervals")
    valid=[v for v in z if v is not None]
    cost=sum(max(0,b-a) for a,b in zip(valid,valid[1:]))
    total=last=0
    for i,j,rise in s["pairs"]:
        require(last<=i<j<n and use[i] and use[j],"overlap or missing endpoints")
        require(rise==h[j]-h[i]-2*e and rise>0,"witness difference")
        last=j
        total+=rise
    require(total==cost==s["cost"],"lower and upper witnesses disagree")
    # Independently compute the best packed set of disjoint rises for each
    # omission. One rise can straddle the omitted window, or none can.
    prefix=[0]*n
    open_cost=[0]*n
    open_cost[0]=h[0]+e
    for i in range(1,n):
        prefix[i]=max(prefix[i-1],h[i]-e-open_cost[i-1])
        open_cost[i]=min(open_cost[i-1],h[i]+e-prefix[i])
    full=prefix[-1]
    require(full==s["full"],"all-points bound")
    width=min(k,max(n-2,0))
    best=full
    if width:
        suffix=0
        close_value=h[-1]-e
        for j in range(n-1,width,-1):
            i=j-width-1
            best=min(best,max(prefix[i]+suffix,close_value-open_cost[i]))
            suffix=max(suffix,close_value-h[j-1]-e)
            close_value=max(close_value,h[j-1]-e+suffix)
    raw=sum(max(0,b-a) for a,b in zip(h,h[1:]))
    return raw,full,full-best,cost,max(n-width-1,0) if width else 0

def verify(doc):
    require(doc["version"]==1 and doc["units"]=="mm","schema")
    parts=doc["segments"]
    require(parts and sum(s["omit"] is not None for s in parts)<=1,"only one contiguous window")
    e,k=doc["error"],doc["maxOmitted"]
    require(type(e) is int and type(k) is int and 0<=e<=1000000 and 0<=k<=100000,"parameters")
    raw,full,deltas,selected,tested=zip(*(verify_segment(s,e,k) for s in parts))
    require(sum(raw)==doc["raw"] and sum(full)==doc["full"],"track totals")
    require(max(deltas)==doc["drop"] and sum(tested)==doc["tested"],"best window")
    require(sum(selected)==doc["lower"]==sum(full)-max(deltas),"global lower bound")
    return sum(selected)

if __name__=="__main__":
    print("Verified lower bound in mm",verify(json.loads(Path(sys.argv[1]).read_bytes())))
