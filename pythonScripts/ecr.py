import boto3

ecr = boto3.client("ecr", region_name="us-east-1")
for name in ("frontend", "backend", "migrate"):
    try:
        ecr.create_repository(repositoryName=f"cloudops/{name}")
    except ecr.exceptions.RepositoryAlreadyExistsException:
        pass
account = boto3.client("sts").get_caller_identity()["Account"]
print(f"{account}.dkr.ecr.us-east-1.amazonaws.com")