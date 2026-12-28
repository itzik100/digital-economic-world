"""Read only. Run with boto3 and AWS credentials in the target account.
No RunInstances, IAM mutations, or stack creation. Not a spending cap.
"""
import json, sys
from decimal import Decimal

def estimate(hourly, storage, ipv4):
    return hourly * 2 + storage * 350 * 24 / 730 + ipv4 * 2

def main(region):
    if region != "eu-north-1":
        raise SystemExit("Expected eu-north-1")
    import boto3
    ec2 = boto3.client("ec2", region_name=region)
    pricing = boto3.client("pricing", region_name="us-east-1")
    def rate(service, unit, **filters):
        result = set()
        for page in pricing.get_paginator("get_products").paginate(
            ServiceCode=service, Filters=[dict(Type="TERM_MATCH", Field=k, Value=v)
                for k,v in dict(regionCode=region, **filters).items()]):
            for raw in page["PriceList"]:
                if service == "AmazonVPC" and not json.loads(raw)["product"]["attributes"]["usagetype"].endswith("PublicIPv4:InUseAddress"):
                    continue
                for term in json.loads(raw)["terms"]["OnDemand"].values():
                    for dim in term["priceDimensions"].values():
                        if dim["unit"] == unit and dim["beginRange"] == "0":
                            result.add(Decimal(dim["pricePerUnit"]["USD"]))
        if len(result) != 1 or min(result)<=0:
            raise ValueError("Verify ambiguous rate manually: "+str(filters))
        return result.pop()
    kind = "g5.xlarge"
    spec = ec2.describe_instance_types(InstanceTypes=[kind])["InstanceTypes"][0]
    zones = ec2.describe_instance_type_offerings(LocationType="availability-zone",
        Filters=[dict(Name="instance-type", Values=[kind])])["InstanceTypeOfferings"]
    quota = boto3.client("service-quotas",region_name=region).get_service_quota(
        ServiceCode="ec2",QuotaCode="L-DB2E81BA")["Quota"]["Value"]
    required = spec["VCpuInfo"]["DefaultVCpus"]
    print(region, kind, "GPU",spec["GpuInfo"]["Gpus"][0]["Name"],
          "vCPUs required", required,"regional G/VT quota",quota,
          "offered zones", [z["Location"] for z in zones])
    if required != 4 or quota < required or not zones:
        raise SystemExit("BLOCKED: insufficient quota, unexpected CPU count or no zone offering")
    win = rate("AmazonEC2","Hrs",instanceType=kind,operatingSystem="Windows",
               tenancy="Shared",preInstalledSw="NA",capacitystatus="Used",operation="RunInstances:0002")
    disk = rate("AmazonEC2","GB-Mo",volumeApiName="gp3",productFamily="Storage")
    ip = rate("AmazonVPC","Hrs",group="VPCPublicIPv4Address")
    print("USD/h Windows",win,"USD/GB-month gp3",disk,"USD/h IPv4",ip)
    print("Approx USD for 2h compute, 2h IP, 24h disk:",round(estimate(win,disk,ip),2))
    print("Check remaining quota, capacity and subnet separately. Excludes tax, transfer, licenses and other services.")
    print("Verify scheduled shutdown after boot. Disk keeps billing while stopped. Export work before deleting stack.")
if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv)>1 else "eu-north-1")
