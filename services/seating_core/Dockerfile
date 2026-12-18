FROM public.ecr.aws/lambda/python:3.12

WORKDIR ${LAMBDA_TASK_ROOT}

# Install runtime dependencies before copying application code for optimal Docker layer caching.
COPY pyproject.toml ./
RUN pip install --no-cache-dir \
    "ortools>=9.11.0" \
    "pydantic>=2.10.0" \
    "boto3>=1.35.0" \
    "reportlab>=4.2.0"

COPY seating_core/ ./seating_core/

CMD ["seating_core.lambda_handlers.solve_strategy_handler"]
