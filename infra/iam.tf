resource "aws_iam_role" "api" {
  name = "${var.project_name}-api"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ec2.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_instance_profile" "api" {
  name = aws_iam_role.api.name
  role = aws_iam_role.api.name
}

resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.api.name
  policy_arn = "arn:${local.partition}:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_role_policy" "api" {
  name = "application-runtime"
  role = aws_iam_role.api.name
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
        Resource = "${aws_s3_bucket.evidence.arn}/*"
      },
      {
        Effect      = "Deny"
        Action      = ["ssm:GetParameter", "ssm:GetParameters", "ssm:GetParametersByPath", "ssm:GetParameterHistory"]
        NotResource = local.runtime_arn
      },
      {
        Effect   = "Allow"
        Action   = ["ssm:GetParameter"]
        Resource = local.runtime_arn
      },
      {
        Effect   = "Allow"
        Action   = ["ecr:GetAuthorizationToken"]
        Resource = "*"
      },
      {
        Effect   = "Allow"
        Action   = ["ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer", "ecr:BatchCheckLayerAvailability"]
        Resource = aws_ecr_repository.backend.arn
      },
    ]
  })
}

resource "aws_ssm_document" "deploy" {
  name            = "${var.project_name}-deploy"
  document_type   = "Command"
  document_format = "JSON"

  content = jsonencode({
    schemaVersion = "2.2"
    description   = "Updates the ISO-Guia backend on EC2."
    parameters = {
      ImageTag = {
        type              = "String"
        allowedPattern    = "^[a-f0-9]{40}-[0-9]+-[0-9]+$"
        interpolationType = "ENV_VAR"
      }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "deploy"
      inputs = {
        timeoutSeconds = "600"
        runCommand = [templatefile("${path.module}/deploy-backend.sh.tftpl", {
          region            = local.region
          frontend_origin   = local.frontend_origin
          evidence_bucket   = aws_s3_bucket.evidence.bucket
          smtp_from         = var.ses_sender_email
          compose_base64    = filebase64("${path.module}/compose.production.yaml")
          caddy_base64      = filebase64("${path.module}/Caddyfile")
          runtime_parameter = local.runtime_parameter
          repository_url    = aws_ecr_repository.backend.repository_url
          registry          = split("/", aws_ecr_repository.backend.repository_url)[0]
        })]
      }
    }]
  })
}

# CI/CD path only. Disabled by default so the local deployment never depends on it.
resource "aws_iam_openid_connect_provider" "github" {
  count          = var.create_github_oidc && var.github_oidc_provider_arn == "" ? 1 : 0
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

resource "aws_iam_role" "github" {
  count = var.create_github_oidc ? 1 : 0
  name  = "${var.project_name}-github-deploy"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Principal = {
        Federated = var.github_oidc_provider_arn != "" ? var.github_oidc_provider_arn : aws_iam_openid_connect_provider.github[0].arn
      }
      Action = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          "token.actions.githubusercontent.com:sub" = "repo:${var.github_repository}:environment:production"
        }
      }
    }]
  })
}

resource "aws_iam_role_policy" "github" {
  count = var.create_github_oidc ? 1 : 0
  name  = "publish-application"
  role  = aws_iam_role.github[0].name
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["ecr:GetAuthorizationToken", "ssm:GetCommandInvocation"]
        Resource = "*"
      },
      {
        Effect = "Allow"
        Action = [
          "ecr:BatchCheckLayerAvailability", "ecr:InitiateLayerUpload",
          "ecr:UploadLayerPart", "ecr:CompleteLayerUpload", "ecr:PutImage",
        ]
        Resource = aws_ecr_repository.backend.arn
      },
      {
        Effect   = "Allow"
        Action   = ["ssm:SendCommand"]
        Resource = [aws_instance.api.arn, aws_ssm_document.deploy.arn]
      },
      {
        Effect   = "Allow"
        Action   = ["amplify:CreateDeployment", "amplify:StartDeployment"]
        Resource = aws_amplify_branch.frontend.arn
      },
      {
        Effect   = "Allow"
        Action   = ["amplify:GetJob"]
        Resource = "${aws_amplify_branch.frontend.arn}/jobs/*"
      },
    ]
  })
}
