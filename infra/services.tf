resource "aws_s3_bucket" "evidence" {
  bucket_prefix = "${substr(var.project_name, 0, 24)}-evidence-"
  # Allows `terraform destroy` to empty the versioned bucket (course demo teardown).
  force_destroy = true
}

resource "aws_s3_bucket_public_access_block" "evidence" {
  bucket                  = aws_s3_bucket.evidence.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "evidence" {
  bucket = aws_s3_bucket.evidence.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "evidence" {
  bucket = aws_s3_bucket.evidence.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_policy" "evidence" {
  bucket = aws_s3_bucket.evidence.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Deny"
      Principal = "*"
      Action    = "s3:*"
      Resource  = [aws_s3_bucket.evidence.arn, "${aws_s3_bucket.evidence.arn}/*"]
      Condition = { Bool = { "aws:SecureTransport" = "false" } }
    }]
  })
  depends_on = [aws_s3_bucket_public_access_block.evidence]
}

resource "aws_ecr_repository" "backend" {
  name                 = "${var.project_name}-backend"
  image_tag_mutability = "IMMUTABLE"
  # Allows `terraform destroy` to delete the repository together with its images.
  force_delete = true
  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_amplify_app" "frontend" {
  name                        = var.project_name
  platform                    = "WEB"
  enable_branch_auto_build    = false
  enable_auto_branch_creation = false

  # Single-page application fallback. Amplify only treats the source as a regular
  # expression when it is wrapped in </ ... />; without the delimiters deep links
  # such as /evaluaciones answer 301 and then 404.
  custom_rule {
    source = "</^[^.]+$|\\.(?!(css|gif|ico|jpg|jpeg|js|png|txt|svg|woff|woff2|ttf|map|json|webp)$)([^.]+$)/>"
    target = "/index.html"
    status = "200"
  }

  custom_headers = <<-EOT
    customHeaders:
      - pattern: '**'
        headers:
          - key: Strict-Transport-Security
            value: max-age=31536000; includeSubDomains
  EOT
}

resource "aws_amplify_branch" "frontend" {
  app_id            = aws_amplify_app.frontend.id
  branch_name       = local.frontend_branch
  stage             = "PRODUCTION"
  enable_auto_build = false
}

# Single verified sender address. SES sends a verification email to it on creation;
# the link must be clicked before any message can be sent. No domain, no DKIM.
# Skipped when an external SMTP provider (for example Gmail) delivers the reports.
resource "aws_sesv2_email_identity" "sender" {
  count          = var.use_ses ? 1 : 0
  email_identity = var.ses_sender_email
}
