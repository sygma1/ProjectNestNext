#!/usr/bin/env python3
"""CloudOps Manager network (us-east-1).

Usage:
  python3 cloudops_vpc.py up        create what is missing (safe to re-run)
  python3 cloudops_vpc.py nat-down  delete the NAT Gateway and Elastic IP (stops their billing)
  python3 cloudops_vpc.py destroy   delete the whole network
"""
import sys

import boto3

REGION = "us-east-1"
PREFIX = "cloudops"
VPC_CIDR = "10.0.0.0/16"
SUBNETS = {  # name: (cidr, az, route table)
    "public1": ("10.0.1.0/24", "a", "public"),
    "public2": ("10.0.2.0/24", "b", "public"),
    "app1": ("10.0.4.0/22", "a", "app"),
    "app2": ("10.0.8.0/22", "b", "app"),
    "db1": ("10.0.21.0/24", "a", "db"),
    "db2": ("10.0.22.0/24", "b", "db"),
}

ALLOWED_CIDR = "0.0.0.0/0"  # set to "<your public IP>/32" to restrict the ALB
FRONTEND_PORT = 3000         # container port of the Next.js app
API_PORT = 3000              # container port of the NestJS API

ec2 = boto3.client("ec2", region_name=REGION)


def tags(resource, name):
    return [{"ResourceType": resource,
             "Tags": [{"Key": "Name", "Value": f"{PREFIX}-{name}"}]}]


def by_name(name):
    return {"Name": "tag:Name", "Values": [f"{PREFIX}-{name}"]}


def in_vpc(vpc):
    return {"Name": "vpc-id", "Values": [vpc]}


def find_vpc():
    found = ec2.describe_vpcs(Filters=[by_name("vpc")])["Vpcs"]
    return found[0]["VpcId"] if found else None


def ensure_vpc():
    vpc = find_vpc()
    if not vpc:
        vpc = ec2.create_vpc(CidrBlock=VPC_CIDR,
                             TagSpecifications=tags("vpc", "vpc"))["Vpc"]["VpcId"]
        ec2.get_waiter("vpc_available").wait(VpcIds=[vpc])
    ec2.modify_vpc_attribute(VpcId=vpc, EnableDnsSupport={"Value": True})
    ec2.modify_vpc_attribute(VpcId=vpc, EnableDnsHostnames={"Value": True})
    return vpc


def ensure_subnet(vpc, name, cidr, az):
    found = ec2.describe_subnets(Filters=[in_vpc(vpc), by_name(name)])["Subnets"]
    if found:
        return found[0]["SubnetId"]
    return ec2.create_subnet(VpcId=vpc, CidrBlock=cidr, AvailabilityZone=REGION + az,
                             TagSpecifications=tags("subnet", name))["Subnet"]["SubnetId"]


def ensure_igw(vpc):
    found = ec2.describe_internet_gateways(
        Filters=[by_name("igw")])["InternetGateways"]
    if found:
        igw = found[0]
    else:
        igw = ec2.create_internet_gateway(
            TagSpecifications=tags("internet-gateway", "igw"))["InternetGateway"]
    if not igw.get("Attachments"):
        ec2.attach_internet_gateway(InternetGatewayId=igw["InternetGatewayId"], VpcId=vpc)
    return igw["InternetGatewayId"]


def find_nats(vpc):
    return ec2.describe_nat_gateways(
        Filters=[in_vpc(vpc), {"Name": "state", "Values": ["pending", "available"]}]
    )["NatGateways"]


def find_eips():
    return ec2.describe_addresses(Filters=[by_name("nat-eip")])["Addresses"]


def ensure_nat(vpc, subnet):
    nats = find_nats(vpc)
    if nats:
        nat = nats[0]["NatGatewayId"]
    else:
        eips = find_eips()
        eip = eips[0] if eips else ec2.allocate_address(
            Domain="vpc", TagSpecifications=tags("elastic-ip", "nat-eip"))
        nat = ec2.create_nat_gateway(
            SubnetId=subnet, AllocationId=eip["AllocationId"],
            TagSpecifications=tags("natgateway", "nat"))["NatGateway"]["NatGatewayId"]
    print("Waiting for the NAT Gateway (a few minutes)...")
    ec2.get_waiter("nat_gateway_available").wait(NatGatewayIds=[nat])
    return nat


def ensure_route_table(vpc, name):
    found = ec2.describe_route_tables(
        Filters=[in_vpc(vpc), by_name(f"{name}-rt")])["RouteTables"]
    if found:
        return found[0]["RouteTableId"]
    return ec2.create_route_table(
        VpcId=vpc, TagSpecifications=tags("route-table", f"{name}-rt")
    )["RouteTable"]["RouteTableId"]


def default_route(table, **target):
    routes = ec2.describe_route_tables(RouteTableIds=[table])["RouteTables"][0]["Routes"]
    exists = any(r.get("DestinationCidrBlock") == "0.0.0.0/0" for r in routes)
    call = ec2.replace_route if exists else ec2.create_route
    call(RouteTableId=table, DestinationCidrBlock="0.0.0.0/0", **target)


def associate(table, subnet):
    linked = ec2.describe_route_tables(
        Filters=[{"Name": "association.subnet-id", "Values": [subnet]}])["RouteTables"]
    if not linked:
        ec2.associate_route_table(RouteTableId=table, SubnetId=subnet)


def ensure_s3_endpoint(vpc, table):
    service = f"com.amazonaws.{REGION}.s3"
    found = ec2.describe_vpc_endpoints(
        Filters=[in_vpc(vpc), {"Name": "service-name", "Values": [service]}]
    )["VpcEndpoints"]
    if not found:
        ec2.create_vpc_endpoint(VpcId=vpc, ServiceName=service,
                                VpcEndpointType="Gateway", RouteTableIds=[table],
                                TagSpecifications=tags("vpc-endpoint", "s3"))


def ensure_group(vpc, name):
    group_name = f"{PREFIX}-{name}-sg"
    found = ec2.describe_security_groups(
        Filters=[in_vpc(vpc), {"Name": "group-name", "Values": [group_name]}]
    )["SecurityGroups"]
    if found:
        return found[0]["GroupId"]
    return ec2.create_security_group(
        GroupName=group_name, Description=f"CloudOps {name}", VpcId=vpc,
        TagSpecifications=tags("security-group", f"{name}-sg"))["GroupId"]


def allow(group, port, cidr=None, source=None):
    rule = {"IpProtocol": "tcp", "FromPort": port, "ToPort": port}
    if cidr:
        rule["IpRanges"] = [{"CidrIp": cidr}]
    else:
        rule["UserIdGroupPairs"] = [{"GroupId": source}]
    try:
        ec2.authorize_security_group_ingress(GroupId=group, IpPermissions=[rule])
    except ec2.exceptions.ClientError as error:
        if error.response["Error"]["Code"] != "InvalidPermission.Duplicate":
            raise


def ensure_security_groups(vpc):
    sg = {n: ensure_group(vpc, n) for n in ("alb", "frontend", "api", "worker", "db")}
    allow(sg["alb"], 80, cidr=ALLOWED_CIDR)
    allow(sg["frontend"], FRONTEND_PORT, source=sg["alb"])
    allow(sg["api"], API_PORT, source=sg["frontend"])
    allow(sg["db"], 5432, source=sg["api"])  # migration and seed tasks use the API group
    allow(sg["db"], 5432, source=sg["worker"])
    return sg


def up():
    vpc = ensure_vpc()
    subnets = {n: ensure_subnet(vpc, n, cidr, az) for n, (cidr, az, _) in SUBNETS.items()}
    igw = ensure_igw(vpc)
    tables = {n: ensure_route_table(vpc, n) for n in ("public", "app", "db")}
    for name, (_, _, table) in SUBNETS.items():
        associate(tables[table], subnets[name])
    default_route(tables["public"], GatewayId=igw)
    nat = ensure_nat(vpc, subnets["public1"])
    default_route(tables["app"], NatGatewayId=nat)
    ensure_s3_endpoint(vpc, tables["app"])
    groups = ensure_security_groups(vpc)

    print(f"\nVPC  {vpc}\nNAT  {nat}")
    for name, subnet in subnets.items():
        print(f"{name:8} {subnet}")
    for name, group in groups.items():
        print(f"{name + '-sg':12} {group}")


def nat_down():
    vpc = find_vpc()
    ids = [n["NatGatewayId"] for n in find_nats(vpc)] if vpc else []
    for nat in ids:
        ec2.delete_nat_gateway(NatGatewayId=nat)
    if ids:
        print("Deleting the NAT Gateway...")
        ec2.get_waiter("nat_gateway_deleted").wait(NatGatewayIds=ids)
    for eip in find_eips():
        ec2.release_address(AllocationId=eip["AllocationId"])
    print("NAT Gateway and Elastic IP removed.")


def destroy():
    """Delete the ALB, ECS services and Aurora first, or AWS will refuse."""
    nat_down()
    vpc = find_vpc()
    if not vpc:
        return
    for e in ec2.describe_vpc_endpoints(Filters=[in_vpc(vpc)])["VpcEndpoints"]:
        ec2.delete_vpc_endpoints(VpcEndpointIds=[e["VpcEndpointId"]])

    groups = [g for g in ec2.describe_security_groups(Filters=[in_vpc(vpc)])["SecurityGroups"]
              if g["GroupName"] != "default"]
    for g in groups:  # remove rules first: groups reference each other
        if g["IpPermissions"]:
            ec2.revoke_security_group_ingress(GroupId=g["GroupId"],
                                              IpPermissions=g["IpPermissions"])
    for g in groups:
        ec2.delete_security_group(GroupId=g["GroupId"])

    for t in ec2.describe_route_tables(Filters=[in_vpc(vpc)])["RouteTables"]:
        if not any(a.get("Main") for a in t["Associations"]):
            for a in t["Associations"]:
                ec2.disassociate_route_table(AssociationId=a["RouteTableAssociationId"])
            ec2.delete_route_table(RouteTableId=t["RouteTableId"])
    for s in ec2.describe_subnets(Filters=[in_vpc(vpc)])["Subnets"]:
        ec2.delete_subnet(SubnetId=s["SubnetId"])
    for g in ec2.describe_internet_gateways(
            Filters=[{"Name": "attachment.vpc-id", "Values": [vpc]}])["InternetGateways"]:
        ec2.detach_internet_gateway(InternetGatewayId=g["InternetGatewayId"], VpcId=vpc)
        ec2.delete_internet_gateway(InternetGatewayId=g["InternetGatewayId"])
    ec2.delete_vpc(VpcId=vpc)
    print("Network deleted.")


if __name__ == "__main__":
    actions = {"up": up, "nat-down": nat_down, "destroy": destroy}
    if len(sys.argv) != 2 or sys.argv[1] not in actions:
        sys.exit(__doc__)
    actions[sys.argv[1]]()