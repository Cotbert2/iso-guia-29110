data "aws_caller_identity" "current" {}
data "aws_partition" "current" {}
data "aws_region" "current" {}

data "aws_ssm_parameter" "ubuntu" {
  count = var.ami_id == "" ? 1 : 0
  name  = "/aws/service/canonical/ubuntu/server/noble/stable/current/${local.ubuntu_arch}/hvm/ebs-gp3/ami-id"
}

# AWS-managed list of CloudFront origin-facing addresses. It counts as 55 rules
# in a security group (default quota: 60), so it must be the only rule that uses it.
data "aws_ec2_managed_prefix_list" "cloudfront" {
  name = "com.amazonaws.global.cloudfront.origin-facing"
}

locals {
  partition         = data.aws_partition.current.partition
  account_id        = data.aws_caller_identity.current.account_id
  region            = data.aws_region.current.region
  ubuntu_arch       = var.architecture == "arm64" ? "arm64" : "amd64"
  docker_platform   = var.architecture == "arm64" ? "linux/arm64" : "linux/amd64"
  instance_type     = coalesce(var.instance_type, var.architecture == "arm64" ? "t4g.small" : "t3.small")
  frontend_branch   = "main"
  frontend_origin   = "https://${local.frontend_branch}.${aws_amplify_app.frontend.default_domain}"
  runtime_parameter = "/${var.project_name}/production/runtime"
  runtime_arn       = "arn:${local.partition}:ssm:${local.region}:${local.account_id}:parameter${local.runtime_parameter}"
}

resource "aws_vpc" "app" {
  cidr_block           = "10.42.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true
}

resource "aws_subnet" "public" {
  vpc_id     = aws_vpc.app.id
  cidr_block = "10.42.1.0/24"
}

resource "aws_internet_gateway" "app" {
  vpc_id = aws_vpc.app.id
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.app.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.app.id
  }
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

resource "aws_security_group" "api" {
  name   = "${var.project_name}-api"
  vpc_id = aws_vpc.app.id
}

# Only CloudFront reaches the instance, over plain HTTP on port 80. No SSH, no 443.
resource "aws_vpc_security_group_ingress_rule" "cloudfront_http" {
  security_group_id = aws_security_group.api.id
  description       = "HTTP from CloudFront origin-facing addresses"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
  prefix_list_id    = data.aws_ec2_managed_prefix_list.cloudfront.id
}

resource "aws_vpc_security_group_egress_rule" "outbound" {
  security_group_id = aws_security_group.api.id
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_instance" "api" {
  ami                         = var.ami_id != "" ? var.ami_id : data.aws_ssm_parameter.ubuntu[0].value
  instance_type               = local.instance_type
  subnet_id                   = aws_subnet.public.id
  vpc_security_group_ids      = [aws_security_group.api.id]
  iam_instance_profile        = aws_iam_instance_profile.api.name
  associate_public_ip_address = true
  user_data                   = file("${path.module}/bootstrap.sh")

  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  root_block_device {
    encrypted   = true
    volume_type = "gp3"
    volume_size = 24
    # The PostgreSQL volume lives on this disk. true keeps `terraform destroy`
    # from leaving a billed orphan volume; back up the database before any
    # replacement of the instance.
    delete_on_termination = true
  }

  tags = { Name = "${var.project_name}-api" }

  lifecycle {
    # Canonical republishes the "current" AMI regularly. Without this, a later
    # plan would replace the instance and destroy the database volume.
    ignore_changes = [ami]
  }

  depends_on = [
    aws_route_table_association.public,
    aws_iam_role_policy_attachment.ssm,
    aws_iam_role_policy.api,
  ]
}

resource "aws_eip" "api" {
  domain   = "vpc"
  instance = aws_instance.api.id

  depends_on = [aws_internet_gateway.app]
}
